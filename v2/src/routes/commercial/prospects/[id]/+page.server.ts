import { error, fail } from "@sveltejs/kit";
import { ChangerStatutOffre } from "@/application/use-cases/changer-statut-offre";
import { ChangerStatutProspect } from "@/application/use-cases/changer-statut-prospect";
import { CreerOffre } from "@/application/use-cases/creer-offre";
import { ErreurMetier } from "@/domain/erreurs";
import {
  TRANSITIONS_OFFRE,
  type StatutOffre,
} from "@/domain/offre";
import {
  TRANSITIONS_PROSPECT,
  type StatutProspect,
} from "@/domain/prospect";
import { withTenant } from "@/infrastructure/db/client";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { DrizzleOffreRepository } from "@/infrastructure/db/repositories/offre-repository";
import { DrizzleProspectRepository } from "@/infrastructure/db/repositories/prospect-repository";
import { auditLogs } from "@/infrastructure/db/schema";
import { centimesDepuisSaisie, formaterEuros } from "@/lib/format";
import { logErreur } from "@/lib/logger";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import type { Actions, PageServerLoad } from "./$types";
import { langueRequete } from "@/lib/server/langue";
import { traductionsStatuts } from "@/lib/i18n-statuts";
import { traductionsCommercial } from "@/lib/i18n-commercial";

const STATUTS_PROSPECT: StatutProspect[] = [
  "nouveau",
  "qualifie",
  "visite",
  "offre",
  "gagne",
  "perdu",
];
const STATUTS_OFFRE: StatutOffre[] = [
  "brouillon",
  "envoyee",
  "acceptee",
  "refusee",
];

export const load: PageServerLoad = async (event) => {
  const langue = langueRequete(event);
  const statuts = traductionsStatuts(langue);
  const t = traductionsCommercial(langue);
  const session = requireRole(event, ["commercial", "admin", "hote"]);
  const tenantId = tenantIdDeSession(session);
  const prospect = await new DrizzleProspectRepository().trouverParId(
    tenantId,
    event.params.id,
  );
  if (!prospect) error(404, "Prospect introuvable");

  const [offres, logements] = await Promise.all([
    new DrizzleOffreRepository().listerParProspect(tenantId, prospect.id),
    new DrizzleLogementRepository().listerParTenant(tenantId),
  ]);
  const parLogement = new Map(logements.map((logement) => [logement.id, logement]));

  return { statuts, t, langue,
    prospect: {
      id: prospect.id,
      nom: prospect.nom,
      email: prospect.email,
      telephone: prospect.telephone,
      source: prospect.source,
      statut: prospect.statut,
      notes: prospect.notes,
    },
    transitionsProspect: TRANSITIONS_PROSPECT[prospect.statut],
    offres: offres.map((offre) => ({
      id: offre.id,
      titre: offre.titre,
      statut: offre.statut,
      montant: formaterEuros(offre.montantCentimes),
      logement: offre.logementId ? parLogement.get(offre.logementId)?.nom ?? null : null,
      notes: offre.notes,
      transitions: TRANSITIONS_OFFRE[offre.statut],
    })),
    logements: logements.map((logement) => ({ id: logement.id, nom: logement.nom })),
  };
};

export const actions = {
  statutProspect: async (event) => {
    const session = requireRole(event, ["commercial", "admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const prospectId = String(donnees.get("prospectId") ?? "");
    const statut = String(donnees.get("statut") ?? "") as StatutProspect;
    if (!prospectId || !STATUTS_PROSPECT.includes(statut)) {
      return fail(400, { ok: false, code: "erreurStatut" as const });
    }
    try {
      const prospect = await new ChangerStatutProspect(
        new DrizzleProspectRepository(),
      ).executer({ tenantId, prospectId, statut });
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "prospect.statut",
          cible: prospect.id,
          ref: prospect.email ?? prospect.nom,
          payload: { statut: prospect.statut },
        }),
      );
      return { ok: true, code: "okStatutProspect" as const, statut: prospect.statut };
    } catch (error) {
      if (error instanceof ErreurMetier) return fail(400, { ok: false, code: "metier" as const, message: error.message });
      logErreur("commercial.statutProspect", error, { tenantId, prospectId });
      return fail(500, { ok: false, code: "erreurInattendueCourt" as const });
    }
  },

  creerOffre: async (event) => {
    const session = requireRole(event, ["commercial", "admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const prospectId = String(donnees.get("prospectId") ?? "");
    const logementId = String(donnees.get("logementId") ?? "") || null;
    const montantCentimes = centimesDepuisSaisie(
      String(donnees.get("montantEuros") ?? ""),
    );
    if (montantCentimes === null) {
      return fail(400, { ok: false, code: "erreurMontant" as const });
    }
    try {
      if (logementId) {
        const logement = await new DrizzleLogementRepository().trouverParId(
          tenantId,
          logementId,
        );
        if (!logement) return fail(400, { ok: false, code: "erreurLogementIntrouvable" as const });
      }
      const offre = await new CreerOffre(
        new DrizzleOffreRepository(),
        new DrizzleProspectRepository(),
      ).executer({
        tenantId,
        prospectId,
        logementId,
        titre: String(donnees.get("titre") ?? ""),
        montantCentimes,
        notes: String(donnees.get("notes") ?? ""),
      });
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "offre.creer",
          cible: offre.id,
          ref: offre.titre,
          payload: { prospectId, montantCentimes },
        }),
      );
      return { ok: true, code: "okOffreCreee" as const, titre: offre.titre };
    } catch (error) {
      if (error instanceof ErreurMetier) return fail(400, { ok: false, code: "metier" as const, message: error.message });
      logErreur("commercial.creerOffre", error, { tenantId, prospectId });
      return fail(500, { ok: false, code: "erreurInattendueCourt" as const });
    }
  },

  statutOffre: async (event) => {
    const session = requireRole(event, ["commercial", "admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const offreId = String(donnees.get("offreId") ?? "");
    const statut = String(donnees.get("statut") ?? "") as StatutOffre;
    if (!offreId || !STATUTS_OFFRE.includes(statut)) {
      return fail(400, { ok: false, code: "erreurStatut" as const });
    }
    try {
      const offre = await new ChangerStatutOffre(
        new DrizzleOffreRepository(),
      ).executer({ tenantId, offreId, statut });
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "offre.statut",
          cible: offre.id,
          ref: offre.titre,
          payload: { statut: offre.statut },
        }),
      );
      return { ok: true, code: "okStatutOffre" as const, statut: offre.statut };
    } catch (error) {
      if (error instanceof ErreurMetier) return fail(400, { ok: false, code: "metier" as const, message: error.message });
      logErreur("commercial.statutOffre", error, { tenantId, offreId });
      return fail(500, { ok: false, code: "erreurInattendueCourt" as const });
    }
  },
} satisfies Actions;
