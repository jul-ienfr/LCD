import { isRedirect, redirect } from "@sveltejs/kit";
import { joursDuMois, moisCourant, moisValide } from "@/domain/calendrier";
import {
  CATEGORIES_DEPENSE,
  IMPUTATIONS_DEPENSE,
  validerDepense,
  type CategorieDepense,
  type ImputationDepense,
} from "@/domain/depense";
import { ErreurMetier } from "@/domain/erreurs";
import { DrizzleDepenseRepository } from "@/infrastructure/db/repositories/depense-repository";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { DrizzleUserRepository } from "@/infrastructure/db/repositories/user-repository";
import { traductionsDepenses } from "@/lib/i18n-depenses";
import { formaterEuros } from "@/lib/format";
import { filtrerParPerimetre } from "@/domain/perimetre";
import { logErreur } from "@/lib/logger";
import { logAudit } from "@/lib/server/audit";
import { exigerConfirmation } from "@/lib/server/confirmation";
import { langueRequete } from "@/lib/server/langue";
import { perimetreDeSession } from "@/lib/server/perimetre";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import { stockageFichiers } from "@/lib/server/stockage";
import type { Actions, PageServerLoad } from "./$types";
import { traductionsNavigation } from "@/lib/i18n-nav";

const TAILLE_MAX = 10 * 1024 * 1024;
const TYPES_ACCEPTES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
]);

function texte(donnees: FormData, nom: string): string {
  return String(donnees.get(nom) ?? "").trim();
}

function lien(suffixe: string): string {
  return `/hote/depenses?${suffixe}`;
}

export const load: PageServerLoad = async (event) => {
  const langue = langueRequete(event);

  const tNav = traductionsNavigation(langue);
  const session = requireRole(event, ["admin", "hote", "comptable"]);
  const tenantId = tenantIdDeSession(session);
  const t = traductionsDepenses(langue);

  const moisParam = event.url.searchParams.get("mois");
  const mois = moisParam && moisValide(moisParam) ? moisParam : moisCourant();
  const jours = joursDuMois(mois);
  const du = event.url.searchParams.get("du") || jours[0]!;
  const au = event.url.searchParams.get("au") || jours[jours.length - 1]!;

  const perimetre = await perimetreDeSession(session, tenantId);
  const [logements, proprietaires, depensesBrutes] = await Promise.all([
    filtrerParPerimetre(
      perimetre,
      await new DrizzleLogementRepository().listerParTenant(tenantId),
    ),
    new DrizzleUserRepository().listerParRole(tenantId, "proprietaire"),
    new DrizzleDepenseRepository().lister(tenantId, { du, au }),
  ]);
  // Une dépense sans logement (frais généraux) n'est visible qu'aux comptes
  // qui gèrent tout le parc : elle n'appartient à personne en particulier.
  const ids = new Set(logements.map((logement) => logement.id));
  const depenses = depensesBrutes.filter(
    (depense) =>
      perimetre.toutLeTenant ||
      (depense.logementId !== null && ids.has(depense.logementId)),
  );

  const logementNoms = new Map(logements.map((l) => [l.id, l.nom]));
  const proprietaireNoms = new Map(proprietaires.map((p) => [p.id, p.name]));
  const total = depenses.reduce((somme, d) => somme + d.montantCentimes, 0);

  return { tNav,
    t,
    langue,
    mois,
    du,
    au,
    logements: logements.map((l) => ({ id: l.id, nom: l.nom })),
    proprietaires: proprietaires.map((p) => ({ id: p.id, nom: p.name })),
    imputations: IMPUTATIONS_DEPENSE.map((i) => ({
      id: i,
      libelle: t.imputations[i],
    })),
    categories: CATEGORIES_DEPENSE.map((c) => ({
      id: c,
      libelle: t.categories[c] ?? c,
    })),
    depenses: depenses.map((d) => ({
      id: d.id,
      date: d.dateDepense,
      libelle: d.libelle,
      categorie: t.categories[d.categorie] ?? d.categorie,
      imputation: t.imputations[d.imputation],
      imputationCible:
        d.imputation === "bien"
          ? (logementNoms.get(d.logementId ?? "") ?? null)
          : d.imputation === "proprietaire"
            ? (proprietaireNoms.get(d.proprietaireId ?? "") ?? null)
            : null,
      montant: formaterEuros(d.montantCentimes),
      justificatifNom: d.justificatif?.nom ?? null,
    })),
    total: formaterEuros(total),
    ok: event.url.searchParams.get("ok"),
    erreur: event.url.searchParams.get("erreur"),
  };
};

export const actions = {
  creer: async (event) => {
    const langue = langueRequete(event);
    const t = traductionsDepenses(langue);
    const session = requireRole(event, ["admin", "hote", "comptable"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();

    const imputation = texte(donnees, "imputation") as ImputationDepense;
    const categorie = texte(donnees, "categorie") as CategorieDepense;
    const logementId = texte(donnees, "logementId") || null;
    const proprietaireId = texte(donnees, "proprietaireId") || null;
    const montantSaisi = Number(texte(donnees, "montant").replace(",", "."));
    const montantCentimes = Number.isFinite(montantSaisi)
      ? Math.round(montantSaisi * 100)
      : 0;

    try {
      const fichier = donnees.get("justificatif");
      let justificatif: {
        cle: string;
        nom: string;
        type: string;
        taille: number;
      } | null = null;

      if (fichier instanceof File && fichier.size > 0) {
        if (fichier.size > TAILLE_MAX) {
          throw new ErreurMetier(
            "DEPENSE_INVALIDE",
            t.errJustificatifTaille,
          );
        }
        if (!TYPES_ACCEPTES.has(fichier.type)) {
          throw new ErreurMetier(
            "DEPENSE_INVALIDE",
            t.errJustificatifType,
          );
        }
        const nom = fichier.name.replace(/[^\w.\-]+/gu, "_").slice(0, 120);
        const cle = `depenses/${tenantId}/${crypto.randomUUID()}-${nom}`;
        await stockageFichiers().put(
          cle,
          new Uint8Array(await fichier.arrayBuffer()),
          fichier.type,
        );
        justificatif = { cle, nom, type: fichier.type, taille: fichier.size };
      }

      const input = {
        tenantId,
        logementId,
        proprietaireId,
        imputation,
        categorie,
        libelle: texte(donnees, "libelle"),
        montantCentimes,
        dateDepense: texte(donnees, "dateDepense"),
        justificatif,
        note: texte(donnees, "note") || null,
        // Minimisation FR-053 : l'identifiant interne suffit ; l'e-mail de
        // l'acteur reste dans le journal d'audit, soumis à sa propre rétention.
        creePar: session.user.id,
      };
      validerDepense(input);
      const depense = await new DrizzleDepenseRepository().creer(input);
      await logAudit(event, {
        action: "depense.creer",
        cible: depense.id,
        payload: {
          montantCentimes,
          imputation,
          categorie,
          logementId,
          proprietaireId,
        },
      });
    } catch (erreur) {
      if (isRedirect(erreur)) throw erreur;
      if (erreur instanceof ErreurMetier) {
        redirect(303, lien(`erreur=${encodeURIComponent(erreur.message)}`));
      }
      logErreur("depenses.creer", erreur, { tenantId });
      redirect(303, lien("erreur=inattendu"));
    }
    redirect(303, lien("ok=enregistre"));
  },

  supprimer: async (event) => {
    const session = requireRole(event, ["admin", "hote", "comptable"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const id = texte(donnees, "id");
    exigerConfirmation(donnees, {
      action: "supprimer",
      retour: "/hote/depenses",
      cible: id,
    });

    try {
      const supprimee = await new DrizzleDepenseRepository().supprimer(
        tenantId,
        id,
      );
      if (supprimee?.justificatif?.cle) {
        await stockageFichiers()
          .delete(supprimee.justificatif.cle)
          .catch((erreur) =>
            logErreur("depenses.supprimerFichier", erreur, { tenantId, id }),
          );
      }
      await logAudit(event, { action: "depense.supprimer", cible: id });
    } catch (erreur) {
      logErreur("depenses.supprimer", erreur, { tenantId, id });
      redirect(303, lien("erreur=inattendu"));
    }
    redirect(303, lien("ok=supprime"));
  },
} satisfies Actions;
