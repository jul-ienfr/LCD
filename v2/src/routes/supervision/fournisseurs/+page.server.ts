import { fail, redirect } from "@sveltejs/kit";
import { ActiverFournisseur } from "@/application/use-cases/activer-fournisseur";
import { AffecterFournisseur } from "@/application/use-cases/affecter-fournisseur";
import { BasculerFournisseur } from "@/application/use-cases/basculer-fournisseur";
import { RetirerFournisseur } from "@/application/use-cases/retirer-fournisseur";
import {
  CATALOGUE_FOURNISSEURS,
  RECOMMANDATIONS_FOURNISSEURS,
  codeFournisseurValide,
  ficheFournisseur,
  type CodeFournisseur,
} from "@/domain/fournisseur";
import { construireAlertesFournisseurs } from "@/domain/alertes-fournisseur";
import { ErreurMetier } from "@/domain/erreurs";
import {
  creerFournisseur,
  fournisseurConfigure,
  webhookFournisseurConfigure,
} from "@/infrastructure/adapters/fournisseurs";
import { withTenant } from "@/infrastructure/db/client";
import { DrizzleDemandeSyncRepository } from "@/infrastructure/db/repositories/demande-sync-repository";
import { DrizzleFournisseurRepository } from "@/infrastructure/db/repositories/fournisseur-repository";
import { auditLogs } from "@/infrastructure/db/schema";
import { acquerirVerrouSysteme } from "@/infrastructure/db/verrou-systeme";
import { jourParis } from "@/lib/date-paris";
import { env } from "@/lib/env";
import { traiterDemandesSync } from "@/lib/server/fournisseur-outbox";
import { creerSynchroniseurFournisseur } from "@/lib/server/fournisseur-runtime";
import { santeLogementFournisseur } from "@/lib/server/fournisseur-sante";
import { logErreur } from "@/lib/logger";
import { exigerConfirmation } from "@/lib/server/confirmation";
import { formaterMessage as tf } from "@/lib/i18n/message";
import { requireSuperAdmin, tenantIdDeSession } from "@/lib/server/session";
import type { Actions, PageServerLoad } from "./$types";
import { langueRequete } from "@/lib/server/langue";
import { traductionsNavigation } from "@/lib/i18n-nav";
import { traductionsFournisseurs } from "@/lib/i18n-staff";

/** Clés de catalogue par fournisseur pour la fiche descriptive. */
const CLES_FICHE: Record<
  string,
  { prix: string; forts: readonly string[]; limites: readonly string[] }
> = {
  beds24: {
    prix: "prixBeds24",
    forts: ["fortsBeds24_1", "fortsBeds24_2", "fortsBeds24_3"],
    limites: ["limitesBeds24_1", "limitesBeds24_2"],
  },
  channex: {
    prix: "prixChannex",
    forts: ["fortsChannex_1", "fortsChannex_2", "fortsChannex_3"],
    limites: ["limitesChannex_1", "limitesChannex_2"],
  },
  smoobu: {
    prix: "prixSmoobu",
    forts: ["fortsSmoobu_1", "fortsSmoobu_2", "fortsSmoobu_3"],
    limites: ["limitesSmoobu_1", "limitesSmoobu_2", "limitesSmoobu_3"],
  },
  hostport: {
    prix: "prixHostport",
    forts: ["fortsHostport_1", "fortsHostport_2", "fortsHostport_3"],
    limites: ["limitesHostport_1", "limitesHostport_2"],
  },
  nobeds: {
    prix: "prixNobeds",
    forts: ["fortsNobeds_1", "fortsNobeds_2", "fortsNobeds_3"],
    limites: ["limitesNobeds_1", "limitesNobeds_2"],
  },
};

const CLES_MOTIF: readonly string[] = [
  "motif1",
  "motif2",
  "motif3",
  "motif4",
  "motif5",
];

const CLES_ALERTE: Record<string, string> = {
  disjoncteur: "alerteDisjoncteur",
  erreur: "alerteErreur",
  jamais: "alerteJamais",
  retard: "alerteRetard",
};

const CLES_MESSAGE_OK: Record<string, string> = {
  actif: "okActif",
  inactif: "okInactif",
  affecte: "okAffecte",
  retire: "okRetire",
  suspendu: "okSuspendu",
  repris: "okRepris",
  demandes: "okDemandes",
};

function texte(donnees: FormData, cle: string): string {
  return String(donnees.get(cle) ?? "").trim();
}

async function auditer(
  session: ReturnType<typeof requireSuperAdmin>,
  action: string,
  cible: string,
  payload: Record<string, unknown>,
  tenantId = tenantIdDeSession(session),
): Promise<void> {
  await withTenant(tenantId, (tx) =>
    tx.insert(auditLogs).values({
      tenantId,
      qui: session.user.email ?? "super-admin",
      action,
      cible,
      ref: String(payload.code ?? payload.fournisseurCode ?? ""),
      payload,
    }),
  );
}

export const load: PageServerLoad = async (event) => {
  const langue = langueRequete(event);
  const tNav = traductionsNavigation(langue);
  const t = traductionsFournisseurs(langue);
  const session = requireSuperAdmin(event);
  const repo = new DrizzleFournisseurRepository();
  const demandesRepo = new DrizzleDemandeSyncRepository();
  const [activations, logements, demandesBrutes] = await Promise.all([
    repo.listerActivations(),
    repo.listerLogementsAvecFournisseur(),
    demandesRepo.listerPourSupervision(20),
  ]);
  const activationParCode = new Map(
    (activations ?? []).map((activation) => [activation.code, activation]),
  );
  // Les clés ne sont rattachées que si le nombre d'entrées correspond, sinon
  // l'écran affiche le texte du domaine : jamais de liste tronquée.
  const clesDeListe = (
    cles: readonly string[] | undefined,
    textes: readonly string[],
  ): (string | null)[] =>
    cles && cles.length === textes.length
      ? textes.map((_, index) => cles[index] ?? null)
      : textes.map(() => null);

  const fiches = CATALOGUE_FOURNISSEURS.map((fiche) => {
    const cles = CLES_FICHE[fiche.code];
    return {
      ...fiche,
      actif: activationParCode.get(fiche.code)?.actif ?? false,
      configure: fournisseurConfigure(fiche.code),
      webhookConfigure: webhookFournisseurConfigure(fiche.code),
      affectations:
        logements?.filter((logement) => logement.fournisseurCode === fiche.code)
          .length ?? 0,
      prixCle: cles?.prix ?? null,
      pointsFortsCles: clesDeListe(cles?.forts, fiche.pointsForts),
      limitesCles: clesDeListe(cles?.limites, fiche.limites),
    };
  });
  const maintenant = new Date();
  const logementsAvecSante = (logements ?? []).map((logement) => ({
    ...logement,
    sante: santeLogementFournisseur(logement, maintenant),
  }));
  const alertes = construireAlertesFournisseurs(logementsAvecSante).map(
    (alerte) => ({
      ...alerte,
      messageCle: CLES_ALERTE[alerte.cle] ?? null,
    }),
  );
  const demandes = (demandesBrutes ?? []).map((demande) => {
    const logement = logements?.find(
      (entree) => entree.logementId === demande.logementId,
    );
    return {
    langue,
      ...demande,
      tenantNom: logement?.tenantNom ?? demande.tenantId,
      logementNom: logement?.logementNom ?? demande.logementId,
    };
  });
  const recommandations = RECOMMANDATIONS_FOURNISSEURS.map((entree, index) => ({
    ...entree,
    motifCle: CLES_MOTIF[index] ?? null,
    principalNom: ficheFournisseur(entree.principal)?.nom ?? entree.principal,
    alternativeNom: entree.alternative
      ? (ficheFournisseur(entree.alternative)?.nom ?? entree.alternative)
      : null,
  }));
  const ok = event.url.searchParams.get("ok");
  const messageCle = ok ? (CLES_MESSAGE_OK[ok] ?? null) : null;
  const messageParams =
    ok === "demandes"
      ? { n: Number(event.url.searchParams.get("relancees") ?? "0") }
      : {};

  return { tNav, t,
    messageCle,
    messageParams,
    email: session.user.email ?? null,
    fiches,
    logements: logementsAvecSante,
    alertes,
    demandes,
    demandesOwnerDisponible: demandesBrutes !== null,
    ownerDisponible: logements !== null,
    recommandations,
  };
};

export const actions = {
  activer: async (event) => {
    const session = requireSuperAdmin(event);
    const t = traductionsFournisseurs(langueRequete(event));
    const donnees = await event.request.formData();
    const code = texte(donnees, "code");
    const actif = texte(donnees, "actif") === "true";
    if (!codeFournisseurValide(code)) {
      return fail(400, { ok: false, message: t.fournisseurInconnu });
    }
    try {
      await new ActiverFournisseur(
        new DrizzleFournisseurRepository(),
      ).executer({ code, actif, acteur: session.user.email ?? "super-admin" });
      await auditer(
        session,
        actif ? "fournisseur.activer" : "fournisseur.desactiver",
        code,
        { code, actif },
      );
    } catch (error) {
      if (error instanceof ErreurMetier) {
        return fail(400, { ok: false, message: error.message });
      }
      logErreur("supervision.fournisseurs.activer", error);
      return fail(500, { ok: false, message: t.erreurActivation });
    }
    redirect(303, `/supervision/fournisseurs?ok=${actif ? "actif" : "inactif"}`);
  },

  affecter: async (event) => {
    const session = requireSuperAdmin(event);
    const t = traductionsFournisseurs(langueRequete(event));
    const donnees = await event.request.formData();
    const tenantId = texte(donnees, "tenantId");
    const logementId = texte(donnees, "logementId");
    const fournisseurCode = texte(donnees, "fournisseurCode");
    if (!codeFournisseurValide(fournisseurCode)) {
      return fail(400, { ok: false, message: t.fournisseurInconnu });
    }
    if (!tenantId || !logementId) {
      return fail(400, { ok: false, message: t.logementManquant });
    }
    try {
      await new AffecterFournisseur(
        new DrizzleFournisseurRepository(),
        // T116 : test de connexion actif en production. Le fournisseur non
        // configuré (clés absentes) retourne null → pas de test, pas de blocage.
        (code) => (fournisseurConfigure(code) ? creerFournisseur(code) : null),
      ).executer({
        tenantId,
        logementId,
        fournisseurCode,
        externalPropertyId: texte(donnees, "externalPropertyId") || null,
        externalRoomTypeId: texte(donnees, "externalRoomTypeId") || null,
        externalRatePlanId: texte(donnees, "externalRatePlanId") || null,
      });
      await auditer(
        session,
        "fournisseur.affecter",
        logementId,
        {
          tenantId,
          logementId,
          fournisseurCode,
          externalPropertyId: texte(donnees, "externalPropertyId"),
        },
        tenantId,
      );
    } catch (error) {
      if (error instanceof ErreurMetier) {
        return fail(400, { ok: false, message: error.message });
      }
      logErreur("supervision.fournisseurs.affecter", error, {
        tenantId,
        logementId,
      });
      return fail(500, { ok: false, message: t.erreurAffectation });
    }
    redirect(303, "/supervision/fournisseurs?ok=affecte");
  },

  basculer: async (event) => {
    const session = requireSuperAdmin(event);
    const t = traductionsFournisseurs(langueRequete(event));
    const donnees = await event.request.formData();
    const tenantId = texte(donnees, "tenantId");
    const logementId = texte(donnees, "logementId");
    const actif = texte(donnees, "actif") === "true";
    if (!tenantId || !logementId) {
      return fail(400, { ok: false, message: t.logementManquant });
    }
    try {
      await new BasculerFournisseur(
        new DrizzleFournisseurRepository(),
      ).executer({ tenantId, logementId, actif });
      await auditer(
        session,
        actif ? "fournisseur.reprendre" : "fournisseur.suspendre",
        logementId,
        { tenantId, logementId, actif },
        tenantId,
      );
    } catch (error) {
      if (error instanceof ErreurMetier) {
        return fail(400, { ok: false, message: error.message });
      }
      logErreur("supervision.fournisseurs.basculer", error, {
        tenantId,
        logementId,
      });
      return fail(500, { ok: false, message: t.erreurBascule });
    }
    redirect(
      303,
      `/supervision/fournisseurs?ok=${actif ? "repris" : "suspendu"}`,
    );
  },

  retirer: async (event) => {
    const session = requireSuperAdmin(event);
    const t = traductionsFournisseurs(langueRequete(event));
    const donnees = await event.request.formData();
    const tenantId = texte(donnees, "tenantId");
    const logementId = texte(donnees, "logementId");
    if (!tenantId || !logementId) {
      return fail(400, { ok: false, message: t.logementManquant });
    }
    // Deux étapes (FR-039) : sans `confirmation`, le fournisseur reste affecté.
    exigerConfirmation(donnees, {
      action: "retirer",
      retour: "/supervision/fournisseurs",
      cible: `${tenantId}:${logementId}`,
    });
    try {
      await new RetirerFournisseur(
        new DrizzleFournisseurRepository(),
      ).executer({ tenantId, logementId });
      await auditer(
        session,
        "fournisseur.retirer",
        logementId,
        { tenantId, logementId },
        tenantId,
      );
    } catch (error) {
      if (error instanceof ErreurMetier) {
        return fail(400, { ok: false, message: error.message });
      }
      logErreur("supervision.fournisseurs.retirer", error, {
        tenantId,
        logementId,
      });
      return fail(500, { ok: false, message: t.erreurRetrait });
    }
    redirect(303, "/supervision/fournisseurs?ok=retire");
  },

  synchroniser: async (event) => {
    const session = requireSuperAdmin(event);
    const t = traductionsFournisseurs(langueRequete(event));
    const donnees = await event.request.formData();
    const tenantId = texte(donnees, "tenantId");
    const logementId = texte(donnees, "logementId");
    if (!tenantId || !logementId) {
      return fail(400, { ok: false, message: t.logementManquant });
    }
    try {
      const verrou = await acquerirVerrouSysteme(
        "fournisseur-sync",
        env.FOURNISSEUR_SYNC_LEASE_MINUTES,
      );
      if (!verrou) {
        return fail(409, { ok: false, message: t.syncDejaEnCours });
      }
      try {
        const resultat = await creerSynchroniseurFournisseur().executer({
          tenantId,
          logementId,
          maintenant: jourParis(),
          horizonJours: env.FOURNISSEUR_SYNC_HORIZON_JOURS,
          joursPasse: env.FOURNISSEUR_SYNC_PAST_DAYS,
          force: true,
        });
        await auditer(
          session,
          "fournisseur.synchroniser",
          logementId,
          {
            tenantId,
            logementId,
            statut: resultat.statut,
            crees: resultat.import.crees,
            conflits: resultat.import.conflits,
          },
          tenantId,
        );
        return {
          ok: resultat.statut !== "configuration_incomplete",
          message: `${tf(t.syncResultat, { statut: resultat.statut })}${
            resultat.message ? ` : ${resultat.message}` : ""
          }`,
          fournisseur: resultat.statut,
        };
      } finally {
        await verrou.liberer().catch((erreur) => {
          logErreur("supervision.fournisseurs.verrou", erreur, {
            tenantId,
            logementId,
          });
        });
      }
    } catch (error) {
      if (error instanceof ErreurMetier) {
        return fail(400, { ok: false, message: error.message });
      }
      logErreur("supervision.fournisseurs.synchroniser", error, {
        tenantId,
        logementId,
      });
      return fail(500, { ok: false, message: t.erreurSynchronisation });
    }
  },

  rejouerDemandes: async (event) => {
    const session = requireSuperAdmin(event);
    const t = traductionsFournisseurs(langueRequete(event));
    let relancees = 0;
    try {
      relancees = await new DrizzleDemandeSyncRepository().relancerToutes();
      await auditer(session, "fournisseur.demandes.rejouer", "demandes_sync", {
        relancees,
      });
      void traiterDemandesSync({ limite: 20 }).catch((error) => {
        logErreur("supervision.fournisseurs.demandes", error);
      });
    } catch (error) {
      logErreur("supervision.fournisseurs.demandes", error);
      return fail(500, { ok: false, message: t.erreurDemandes });
    }
    redirect(303, `/supervision/fournisseurs?ok=demandes&relancees=${relancees}`);
  },

  tester: async (event) => {
    const session = requireSuperAdmin(event);
    const t = traductionsFournisseurs(langueRequete(event));
    const donnees = await event.request.formData();
    const code = texte(donnees, "code");
    if (!codeFournisseurValide(code)) {
      return fail(400, { ok: false, message: t.fournisseurInconnu });
    }
    if (!fournisseurConfigure(code as CodeFournisseur)) {
      return fail(400, { ok: false, message: t.cleEnvAbsente });
    }
    try {
      const resultat = await creerFournisseur(code).testerConnexion();
      await auditer(session, "fournisseur.tester", code, {
        code,
        ok: resultat.ok,
      });
      return {
        ok: resultat.ok,
        message: resultat.message,
        fournisseur: code,
      };
    } catch (error) {
      if (error instanceof ErreurMetier) {
        return fail(400, { ok: false, message: error.message, fournisseur: code });
      }
      logErreur("supervision.fournisseurs.tester", error, { code });
      return fail(500, {
        ok: false,
        message: t.erreurTest,
        fournisseur: code,
      });
    }
  },
} satisfies Actions;
