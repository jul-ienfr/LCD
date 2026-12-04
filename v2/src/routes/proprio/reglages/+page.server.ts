/**
 * /proprio/reglages — politique de prolongation du logement (spec 008, T022 decies).
 *
 * Ouvert aux trois profils prévus par la spec : propriétaire (ses logements),
 * gestionnaire, administrateur. Le propriétaire n'a pas accès à `/hote`, donc
 * cet écran existe séparément : le priver d'un réglage commercial qui le
 * concerne serait une décision que personne n'a prise.
 *
 * Ce que l'écran NE fait pas : appliquer le changement aux séjours en cours.
 * Un voyageur qui a déjà vu un prix garde ce prix — `calculerProlongation`
 * relit la politique au moment de calculer, mais une prolongation déjà
 * chiffrée et acceptée n'est jamais recalculée.
 */

import { isRedirect } from "@sveltejs/kit";
import { fail } from "@sveltejs/kit";
import { ErreurMetier } from "@/domain/erreurs";
import {
  POLITIQUES_PROLONGATION,
  REMISE_BP_DEFAUT,
  REMISE_BP_MAX,
  validerPolitique,
} from "@/domain/ha/politique-tarifaire";
import { withTenant } from "@/infrastructure/db/client";
import { auditLogs } from "@/infrastructure/db/schema";
import { DrizzleLogementProprietaireRepository } from "@/infrastructure/db/repositories/logement-proprietaire-repository";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { traductionsHa } from "@/lib/i18n-ha";
import { langueRequete } from "@/lib/server/langue";
import { logErreur } from "@/lib/logger";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import type { Actions, PageServerLoad } from "./$types";

function nombre(valeur: FormDataEntryValue | null): number | null {
  const texte = String(valeur ?? "").trim();
  if (!texte) return null;
  const valeur2 = Number(texte);
  return Number.isFinite(valeur2) ? valeur2 : null;
}

export const load: PageServerLoad = async (event) => {
  const session = requireRole(event, ["proprietaire", "admin", "hote"]);
  const tenantId = tenantIdDeSession(session);
  const d = traductionsHa(langueRequete(event));

  const logements =
    session.user.role === "proprietaire"
      ? await new DrizzleLogementProprietaireRepository().listerLogements(
          tenantId,
          session.user.id,
        )
      : await new DrizzleLogementRepository().listerParTenant(tenantId);

  const demande = event.url.searchParams.get("logement") ?? "";
  const logement =
    logements.find((l) => l.id === demande) ?? logements[0] ?? null;

  return {
    d,
    polititiques: POLITIQUES_PROLONGATION,
    remiseMax: REMISE_BP_MAX,
    remiseDefaut: REMISE_BP_DEFAUT,
    logements: logements.map((l) => ({ id: l.id, nom: l.nom })),
    logement: logement
      ? {
          id: logement.id,
          nom: logement.nom,
          politique: logement.prolongationPolitique ?? "grille_courante",
          remiseBp: logement.prolongationRemiseBp ?? REMISE_BP_DEFAUT,
        }
      : null,
  };
};

export const actions = {
  enregistrer: async (event) => {
    const session = requireRole(event, ["proprietaire", "admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const d = traductionsHa(langueRequete(event));
    const donnees = await event.request.formData();

    const logementId = String(donnees.get("logementId") ?? "").trim();
    const politique = String(donnees.get("politique") ?? "").trim();
    const remiseBrute = donnees.get("remiseBp");
    // Le champ est un pourcentage : on le convertit en points de base. Accepter
    // directement des bp ferait saisir 1000 pour « 10 % », ce que personne ne
    // fait spontanément.
    const pourcentage = nombre(remiseBrute);
    const remiseBp = pourcentage === null ? null : Math.round(pourcentage * 100);

    try {
      const choix = validerPolitique({ politique, remiseBp });

      // Le logement doit être dans le périmètre : sans ce contrôle, l'écran
      // servirait de sonde pour deviner les logements du tenant.
      const perimetre =
        session.user.role === "proprietaire"
          ? (
              await new DrizzleLogementProprietaireRepository().listerLogements(
                tenantId,
                session.user.id,
              )
            ).map((l) => l.id)
          : null;
      if (perimetre && !perimetre.includes(logementId)) {
        return fail(403, { ok: false, message: d.refuseNonAutorise });
      }

      const misAJour = await new DrizzleLogementRepository().definirProlongation(
        tenantId,
        logementId,
        choix,
      );
      if (!misAJour) {
        return fail(404, { ok: false, message: d.aucunLogement });
      }

      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "logement.prolongation",
          cible: logementId,
          ref: misAJour.code,
          payload: {
            politique: choix.politique,
            remiseBp: choix.remiseBp,
            ecran: "proprio.reglages",
          },
        }),
      );

      return { ok: true, message: d.fait };
    } catch (erreur) {
      if (isRedirect(erreur)) throw erreur;
      if (erreur instanceof ErreurMetier) {
        return fail(400, { ok: false, message: erreur.message });
      }
      logErreur("proprio.reglages", erreur, { tenantId, logementId });
      return fail(500, { ok: false, message: d.echec });
    }
  },
} satisfies Actions;
