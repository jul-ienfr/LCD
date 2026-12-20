import type { Actions, PageServerLoad } from "./$types";
import {
  lireVersionPubliee,
  listerVersionsApparence,
} from "@/lib/server/apparence";
import { lireSeuilsAlerte, ecrireSeuilsAlerte } from "@/lib/server/seuils-alerte";
import { ecrireCadencesTaches } from "@/lib/server/cadences-taches";
import {
  ecrireReglesEscalade,
  lireReglesEscalade,
} from "@/lib/server/regles-escalade";
import { logAudit } from "@/lib/server/audit";
import { DrizzleSupervisionRepository } from "@/infrastructure/db/repositories/supervision-repository";
import { DrizzleEvenementsStripeRepository } from "@/infrastructure/db/repositories/evenements-stripe-repository";
import { requireSuperAdmin } from "@/lib/server/session";
import {
  lireSanteBox,
  lireSanteDisque,
  lireSanteTls,
} from "@/lib/server/sante-systeme";
import {
  acquitterAlerte,
  canalAlerteConfigure,
  envoyerAlerteTest,
  listerAlertes,
} from "@/lib/server/alertes-exploitation";
import {
  ignorerEvenementStripe,
  rejouerEvenementStripe,
} from "@/lib/server/evenements-stripe";
import { santeDesTaches } from "@/lib/server/journal-execution";
import { logErreur } from "@/lib/logger";
import { redirect } from "@sveltejs/kit";
import { langueRequete } from "@/lib/server/langue";
import { traductionsNavigation } from "@/lib/i18n-nav";
import { traductionsStatuts } from "@/lib/i18n-statuts";
import { traductionsSupervision } from "@/lib/i18n-staff";

export const load: PageServerLoad = async (event) => {
  const langue = langueRequete(event);
  const tNav = traductionsNavigation(langueRequete(event));
  const statuts = traductionsStatuts(langueRequete(event));
  const t = traductionsSupervision(langue);
  const session = requireSuperAdmin(event);
  const evenementsStripeRepo = new DrizzleEvenementsStripeRepository();
  const [
    version,
    versions,
    situation,
    disque,
    tls,
    box,
    alertes,
    taches,
    evenementsStripe,
    seuilsAlerte,
    reglesEscalade,
  ] = await Promise.all([
    lireVersionPubliee(),
    listerVersionsApparence(5),
    new DrizzleSupervisionRepository().situation(),
    lireSanteDisque(),
    lireSanteTls(),
    lireSanteBox(),
    listerAlertes({ statut: "ouverte", limite: 100 }).catch((erreur) => {
      logErreur("supervision.alertes", erreur);
      return [];
    }),
    santeDesTaches().catch((erreur) => {
      logErreur("supervision.taches", erreur);
      return [];
    }),
    evenementsStripeRepo.listerRecents(20).catch((erreur) => {
      logErreur("supervision.stripe", erreur);
      return [];
    }),
    lireSeuilsAlerte().catch(() => null),
    lireReglesEscalade().catch((erreur) => {
      logErreur("supervision.escalade", erreur);
      return null;
    }),
  ]);

  return {
    langue, tNav, t, statuts,
    email: session.user.email,
    situation,
    sante: { disque, tls, box },
    alertes,
    canalAlerteConfigure: canalAlerteConfigure(),
    taches: taches.map((tache) => ({
      nom: tache.nom,
      libelle: tache.libelle,
      cadenceMinutes: tache.cadenceMinutes,
      critique: tache.critique,
      runbook: tache.runbook,
      etat: tache.sante.etat,
      ageMinutes: tache.sante.ageMinutes,
      seuilMinutes: tache.sante.seuilMinutes,
      derniereExecution: tache.derniereExecution?.toISOString() ?? null,
      dernierStatut: tache.dernierStatut,
    })),
    evenementsStripe: evenementsStripe.map((trace) => ({
      evenementId: trace.evenementId,
      type: trace.type,
      objetId: trace.objetId,
      statut: trace.statut,
      erreur: trace.erreur,
      tentatives: trace.tentatives,
      recuLe: trace.recuLe.toISOString(),
      traiteLe: trace.traiteLe?.toISOString() ?? null,
      rejoueLe: trace.rejoueLe?.toISOString() ?? null,
    })),
    version: version
      ? { version: version.version, publieLe: version.publieLe }
      : null,
    versions: versions.map((entree) => ({
      id: entree.id,
      version: entree.version,
      statut: entree.statut,
      publieLe: entree.publieLe,
    })),
    seuilsAlerte,
    reglesEscalade: reglesEscalade
      ? {
          delaiPremiereReponseMinutes: reglesEscalade.delaiPremiereReponseMinutes,
          motsClesUrgence: [...reglesEscalade.motsClesUrgence].join(", "),
        }
      : null,
    seuilsEtat: event.url.searchParams.get("seuils"),
    escaladeEtat: event.url.searchParams.get("escalade"),
    canalTest: event.url.searchParams.get("canal")
      ? {
          envoye: event.url.searchParams.get("canal") === "ok",
          raison: event.url.searchParams.get("raison"),
        }
      : null,
  };
};

export const actions = {
  acquitter: async (event) => {
    requireSuperAdmin(event);
    const donnees = await event.request.formData();
    const cle = String(donnees.get("cle") ?? "");
    if (cle) {
      try {
        await acquitterAlerte(cle);
      } catch (erreur) {
        logErreur("supervision.acquitter", erreur, { cle });
      }
    }
    redirect(303, "/supervision?acquittee=1");
  },
  rejouer: async (event) => {
    requireSuperAdmin(event);
    const donnees = await event.request.formData();
    const evenementId = String(donnees.get("evenementId") ?? "");
    if (!evenementId) {
      redirect(303, "/supervision?rejeu=invalide");
    }
    try {
      await rejouerEvenementStripe(evenementId);
      redirect(303, "/supervision?rejeu=ok");
    } catch (erreur) {
      logErreur("supervision.rejouerStripe", erreur, { evenementId });
      redirect(303, "/supervision?rejeu=echec");
    }
  },
  ignorerEvenement: async (event) => {
    requireSuperAdmin(event);
    const donnees = await event.request.formData();
    const evenementId = String(donnees.get("evenementId") ?? "");
    if (!evenementId) {
      redirect(303, "/supervision?rejeu=invalide");
    }
    try {
      await ignorerEvenementStripe(evenementId);
      redirect(303, "/supervision?rejeu=ignore");
    } catch (erreur) {
      logErreur("supervision.ignorerStripe", erreur, { evenementId });
      redirect(303, "/supervision?rejeu=echec");
    }
  },
  seuils: async (event) => {
    requireSuperAdmin(event);
    const donnees = await event.request.formData();
    const nombre = (nom: string): number | undefined => {
      const valeur = donnees.get(nom);
      if (valeur === null || String(valeur).trim() === "") return undefined;
      const n = Number(valeur);
      return Number.isFinite(n) ? n : undefined;
    };
    // FR-014 : cadences par tâche (`cadence.<nom>`), vide = retour au défaut.
    const cadences: Record<string, number | null> = {};
    for (const [cle, valeur] of donnees.entries()) {
      if (!cle.startsWith("cadence.")) continue;
      const nom = cle.slice("cadence.".length);
      const texte = String(valeur).trim();
      if (texte === "") {
        cadences[nom] = null;
        continue;
      }
      const n = Number(texte);
      if (Number.isFinite(n) && n > 0) cadences[nom] = n;
    }
    try {
      const seuils = await ecrireSeuilsAlerte({
        disqueGo: nombre("disqueGo"),
        tlsJours: nombre("tlsJours"),
        heartbeatBoxMinutes: nombre("heartbeatBoxMinutes"),
        notificationDelaiMinutes: nombre("notificationDelaiMinutes"),
      });
      const cadencesEcrites = Object.keys(cadences).length
        ? await ecrireCadencesTaches(cadences)
        : null;
      await logAudit(event, {
        action: "supervision.seuils",
        cible: "seuils-alerte",
        payload: { ...seuils, cadences: cadencesEcrites },
      });
    } catch (erreur) {
      logErreur("supervision.seuils", erreur);
      redirect(303, "/supervision?seuils=echec");
    }
    redirect(303, "/supervision?seuils=ok");
  },
  /**
   * FR-050 : règles d'escalade messagerie (délai de première réponse,
   * mots-clés d'urgence), modifiables sans redéploiement comme les seuils.
   */
  escalade: async (event) => {
    requireSuperAdmin(event);
    const donnees = await event.request.formData();
    const delaiBrut = String(donnees.get("delaiPremiereReponseMinutes") ?? "").trim();
    const motsBruts = String(donnees.get("motsClesUrgence") ?? "");
    const delai = Number(delaiBrut);
    try {
      await ecrireReglesEscalade({
        ...(delaiBrut !== "" && Number.isFinite(delai)
          ? { delaiPremiereReponseMinutes: delai }
          : {}),
        ...(motsBruts.trim() !== "" ? { motsClesUrgence: motsBruts } : {}),
      });
      await logAudit(event, {
        action: "supervision.escalade",
        cible: "regles-escalade",
        payload: { delaiPremiereReponseMinutes: delaiBrut, motsClesUrgence: motsBruts },
      });
    } catch (erreur) {
      logErreur("supervision.escalade", erreur);
      redirect(303, "/supervision?escalade=echec");
    }
    redirect(303, "/supervision?escalade=ok");
  },
  /**
   * FR-003 : teste le canal d'alerte sortant. Envoie un message de test sur
   * le canal configuré et renvoie le résultat — la preuve de réception
   * reste humaine (regarder la boîte), mais un envoi en échec est visible.
   */
  testerCanal: async (event) => {
    const session = requireSuperAdmin(event);
    const resultat = await envoyerAlerteTest(langueRequete(event));
    await logAudit(event, {
      action: "supervision.tester_canal",
      cible: "canal-alerte",
      payload: {
        envoye: resultat.envoye,
        raison: resultat.raison ?? null,
        par: session.user.email,
      },
    }).catch((erreur) => logErreur("supervision.testerCanal.audit", erreur));
    const parametres = new URLSearchParams({
      canal: resultat.envoye ? "ok" : "echec",
    });
    if (!resultat.envoye && resultat.raison) {
      parametres.set("raison", resultat.raison.slice(0, 200));
    }
    redirect(303, `/supervision?${parametres.toString()}`);
  },
} satisfies Actions;
