import { isRedirect, redirect } from "@sveltejs/kit";
import {
  DesactiverLieuTourisme,
  EnregistrerLieuTourisme,
  ListerLieuxTourisme,
} from "@/application/use-cases/tourisme";
import { ErreurMetier } from "@/domain/erreurs";
import { CATEGORIES_LIEU } from "@/domain/tourisme";
import { withTenant } from "@/infrastructure/db/client";
import { DrizzleLieuxTourismeRepository } from "@/infrastructure/db/repositories/lieux-tourisme-repository";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { auditLogs } from "@/infrastructure/db/schema";
import {
  exigerGestionLogement,
  exigerPorteeTenant,
  filtrerParPerimetre,
} from "@/domain/perimetre";
import { logErreur } from "@/lib/logger";
import { exigerConfirmation } from "@/lib/server/confirmation";
import { echecSaisie } from "@/lib/server/saisie";
import { perimetreDeSession } from "@/lib/server/perimetre";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import type { Actions, PageServerLoad } from "./$types";
import { langueRequete } from "@/lib/server/langue";
import { traductionsTourisme } from "@/lib/i18n-tourisme";
import { traductionsNavigation } from "@/lib/i18n-nav";

function texte(donnees: FormData, nom: string): string {
  return String(donnees.get(nom) ?? "").trim();
}

function retour(suffixe: string): never {
  redirect(303, `/hote/tourisme?${suffixe}`);
}

export const load: PageServerLoad = async (event) => {
  const langue = langueRequete(event);

  const t = traductionsTourisme(langue);
  const tNav = traductionsNavigation(langue);
  const session = requireRole(event, ["admin", "hote"]);
  const tenantId = tenantIdDeSession(session);
  const perimetre = await perimetreDeSession(session, tenantId);
  const logements = filtrerParPerimetre(
    perimetre,
    await new DrizzleLogementRepository().listerParTenant(tenantId),
  );
  const logementId = logements[0]?.id ?? "";
  const lieux = logementId
    ? await new ListerLieuxTourisme(new DrizzleLieuxTourismeRepository()).executer(
        tenantId,
        logementId,
        { inclureInactifs: true },
      )
    : [];

  return { t, tNav,
    langue,
    logements: logements.map((logement) => ({ id: logement.id, nom: logement.nom })),
    lieux: lieux.map((lieu) => ({
      id: lieu.id,
      slug: lieu.slug,
      nom: lieu.nom,
      categorie: lieu.categorie,
      commune: lieu.commune,
      acces: lieu.acces,
      prix: lieu.prixIndicatif,
      extraId: lieu.extraId,
      lien: lieu.lien,
      actif: lieu.actif,
    })),
    categories: CATEGORIES_LIEU.map((categorie) => ({ id: categorie })),
    ok: event.url.searchParams.get("ok"),
    erreur: event.url.searchParams.get("erreur"),
  };
};

export const actions = {
  enregistrer: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const slug = texte(donnees, "slug");

    try {
      // Un lieu rattaché à un logement exige le droit de le gérer ; un lieu
      // commun à l'espace reste réservé aux comptes qui gèrent tout le parc.
      const logementCible = texte(donnees, "logementId") || null;
      if (logementCible) {
        exigerGestionLogement(
          await perimetreDeSession(session, tenantId),
          logementCible,
        );
      } else {
        exigerPorteeTenant(await perimetreDeSession(session, tenantId));
      }
      await new EnregistrerLieuTourisme(new DrizzleLieuxTourismeRepository()).executer({
        tenantId,
        logementId: logementCible,
        slug,
        nom: texte(donnees, "nom"),
        categorie: texte(donnees, "categorie"),
        commune: texte(donnees, "commune") || null,
        acces: texte(donnees, "acces") || null,
        prixIndicatif: texte(donnees, "prixIndicatif") || null,
        lien: texte(donnees, "lien") || null,
        mode: texte(donnees, "mode") || null,
        extraId: texte(donnees, "extraId") || null,
      });

      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "tourisme.enregistrer",
          cible: slug,
          payload: { logementId: logementCible },
        }),
      );
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (error instanceof ErreurMetier) {
        return echecSaisie(donnees, error.message);
      }
      logErreur("tourisme.enregistrer", error, { tenantId });
      return echecSaisie(donnees, "inattendu", { statut: 500 });
    }

    retour("ok=enregistre");
  },

  desactiver: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const slug = texte(donnees, "slug");

    // FR-039 : la désactivation retire le lieu de la surface publique — geste
    // destructeur, donc confirmation en deux étapes.
    exigerConfirmation(donnees, {
      action: "desactiver",
      retour: "/hote/tourisme",
      cible: slug,
    });

    try {
      // Le slug seul ne dit pas le logement : on le relit pour refuser une
      // désactivation hors périmètre (ou d'un lieu commun).
      const depot = new DrizzleLieuxTourismeRepository();
      const lieu = await depot.trouverParSlug(tenantId, slug);
      if (!lieu) return echecSaisie(donnees, "introuvable");
      const perimetre = await perimetreDeSession(session, tenantId);
      if (lieu.logementId) {
        exigerGestionLogement(perimetre, lieu.logementId);
      } else {
        exigerPorteeTenant(perimetre);
      }
      await new DesactiverLieuTourisme(depot).executer(tenantId, slug);
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "tourisme.desactiver",
          cible: slug,
        }),
      );
    } catch (error) {
      if (isRedirect(error)) throw error;
      logErreur("tourisme.desactiver", error, { tenantId });
      return echecSaisie(donnees, "inattendu", { statut: 500 });
    }

    retour("ok=desactive");
  },
} satisfies Actions;
