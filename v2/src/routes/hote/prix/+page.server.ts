import { isRedirect, redirect } from "@sveltejs/kit";
import { DefinirPlageRestrictions } from "@/application/use-cases/definir-plage-restrictions";
import { DefinirPrixJour } from "@/application/use-cases/definir-prix-jour";
import { DefinirPrixPlage } from "@/application/use-cases/definir-prix-plage";
import { DefinirRestrictionSejour } from "@/application/use-cases/definir-restriction-sejour";
import {
  dateIsoValide,
  decalerMois,
  grilleMois,
  joursDuMois,
  moisCourant,
  moisEnFrancais,
  moisValide,
} from "@/domain/calendrier";
import { ErreurMetier } from "@/domain/erreurs";
import {
  ajustementPlanValide,
  codePlanValide,
  fusionnerRestrictionsPlan,
  fusionnerTarifsPlan,
  modePlanValide,
  nomPlanValide,
  prioritePlanValide,
} from "@/domain/plan-tarifaire";
import { decrireRestriction } from "@/domain/restriction-sejour";
import {
  AJUSTEMENT_STRATEGIE_PRIX,
  DESCRIPTIONS_STRATEGIE_PRIX,
  LIBELLES_STRATEGIE_PRIX,
  STRATEGIES_PRIX,
  appliquerStrategiePrix,
  strategiePrixValide,
} from "@/domain/strategie-prix";
import { withTenant } from "@/infrastructure/db/client";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { DrizzlePlanTarifaireRepository } from "@/infrastructure/db/repositories/plan-tarifaire-repository";
import { DrizzleRestrictionSejourRepository } from "@/infrastructure/db/repositories/restriction-sejour-repository";
import { DrizzleTarifRepository } from "@/infrastructure/db/repositories/tarif-repository";
import { DrizzleTarificationRepository } from "@/infrastructure/db/repositories/tarification-repository";
import { auditLogs } from "@/infrastructure/db/schema";
import { filtrerParPerimetre, exigerGestionLogement } from "@/domain/perimetre";
import { centimesDepuisSaisie, formaterEuros } from "@/lib/format";
import { traductionsPrix } from "@/lib/i18n-prix";
import { logErreur } from "@/lib/logger";
import { planifierSyncFournisseur } from "@/lib/server/fournisseur-outbox";
import { exigerConfirmation } from "@/lib/server/confirmation";
import { perimetreDeSession } from "@/lib/server/perimetre";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import { echecSaisie } from "@/lib/server/saisie";
import type { Actions, PageServerLoad } from "./$types";
import { langueRequete } from "@/lib/server/langue";
import { traductionsNavigation } from "@/lib/i18n-nav";

function moisLocalise(mois: string, langue: string): string {
  const libelle = new Intl.DateTimeFormat(langue, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${mois}-01T12:00:00Z`));
  return libelle.charAt(0).toUpperCase() + libelle.slice(1);
}

function texte(donnees: FormData, nom: string): string {
  return String(donnees.get(nom) ?? "").trim();
}

function lien(
  mois: string,
  logementId: string,
  planTarifaireId?: string | null,
): string {
  const base = `/hote/prix?mois=${mois}&logement=${logementId}`;
  return planTarifaireId
    ? `${base}&plan=${encodeURIComponent(planTarifaireId)}`
    : base;
}

function entierOuNull(valeur: string): number | null {
  return valeur === "" ? null : Number(valeur);
}

function booleenOuNull(valeur: string): boolean | null {
  if (valeur === "true") return true;
  if (valeur === "false") return false;
  return null;
}

async function planDuFormulaire(
  donnees: FormData,
  tenantId: string,
  logementId: string,
  messagePlanIntrouvable: string,
) {
  const planId = texte(donnees, "planId");
  if (!planId) return null;
  const plan = await new DrizzlePlanTarifaireRepository().trouverParId(
    tenantId,
    planId,
  );
  if (!plan || plan.logementId !== logementId) {
    throw new ErreurMetier(
      "PLAN_TARIFAIRE_INVALIDE",
      messagePlanIntrouvable,
    );
  }
  return plan;
}

export const load: PageServerLoad = async (event) => {
  const langue = langueRequete(event);

  const t = traductionsPrix(langue);
  const tNav = traductionsNavigation(langue);
  const session = requireRole(event, ["admin", "hote"]);
  const tenantId = tenantIdDeSession(session);
  const moisParam = event.url.searchParams.get("mois");
  const mois = moisParam && moisValide(moisParam) ? moisParam : moisCourant();

  const perimetre = await perimetreDeSession(session, tenantId);
  const logements = filtrerParPerimetre(
    perimetre,
    await new DrizzleLogementRepository().listerParTenant(tenantId),
  );
  if (logements.length === 0) {
    return { tNav,
      t: traductionsPrix(langue),
      langue,
      vide: true,
      mois,
      moisLibelle: moisLocalise(mois, langue),
      logements: [],
      logement: null,
      jours: traductionsPrix(langue).jours,
      grille: [],
      tarifs: 0,
      restrictions: 0,
      cutoffJours: 0,
      bufferJours: 0,
      strategiePrix: "equilibre",
      strategies: STRATEGIES_PRIX.map((code) => ({
        code,
        libelle: LIBELLES_STRATEGIE_PRIX[code],
        description: DESCRIPTIONS_STRATEGIE_PRIX[code],
        ajustement: AJUSTEMENT_STRATEGIE_PRIX[code],
      })),
      plans: [],
      planId: "",
      planNom: t.tarifBase,
      dateDefaut: "",
      precedent: "",
      suivant: "",
      courant: "",
      ok: null,
      erreur: null,
      prix: null,
    };
  }

  const logement =
    logements.find((entree) => entree.id === event.url.searchParams.get("logement")) ??
    logements[0]!;
  const jours = joursDuMois(mois);
  const premier = jours[0]!;
  const dernier = jours[jours.length - 1]!;
  const plans = await new DrizzlePlanTarifaireRepository().listerParLogement(
    tenantId,
    logement.id,
  );
  const planParam = event.url.searchParams.get("plan");
  const plan = plans.find((entree) => entree.id === planParam) ?? null;
  const planTarifaireId = plan?.id ?? null;
  const tarification = new DrizzleTarificationRepository();
  const [
    tarifsBase,
    restrictionsBase,
    saisonsBase,
    reglesLastMinuteBase,
    reglesGapBase,
    remisesSejourBase,
    plancherCentimes,
  ] = await Promise.all([
    new DrizzleTarifRepository().listerParMois(
      tenantId,
      logement.id,
      premier,
      dernier,
    ),
    new DrizzleRestrictionSejourRepository().listerParPeriode(
      tenantId,
      logement.id,
      premier,
      dernier,
    ),
    tarification.listerSaisons(tenantId, logement.id),
    tarification.listerReglesLastMinute(tenantId, logement.id),
    tarification.listerReglesGap(tenantId, logement.id),
    tarification.listerRemisesSejour(tenantId, logement.id),
    tarification.lirePlancher(tenantId, logement.id),
  ]);
  let tarifs: { date: string; prixCentimes: number }[] = tarifsBase;
  let restrictions = restrictionsBase;
  if (plan) {
    const [tarifsPlan, restrictionsPlan] = await Promise.all([
      new DrizzleTarifRepository().listerParMois(
        tenantId,
        logement.id,
        premier,
        dernier,
        plan.id,
      ),
      new DrizzleRestrictionSejourRepository().listerParPeriode(
        tenantId,
        logement.id,
        premier,
        dernier,
        plan.id,
      ),
    ]);
    tarifs = fusionnerTarifsPlan(
      tarifsBase.map((tarif) => ({
        date: tarif.date,
        prixCentimes: tarif.prixCentimes,
      })),
      tarifsPlan.map((tarif) => ({
        date: tarif.date,
        prixCentimes: tarif.prixCentimes,
      })),
      plan.mode,
      plan.ajustementPourcentage,
    );
    restrictions = fusionnerRestrictionsPlan(
      restrictionsBase,
      restrictionsPlan,
      plan.mode === "derive" && plan.heriteRestrictions,
    );
  }
  const prixParDate = new Map(tarifs.map((tarif) => [tarif.date, tarif.prixCentimes]));
  const restrictionParDate = new Map(
    restrictions.map((restriction) => [restriction.date, restriction]),
  );
  const aujourdHui = new Date().toISOString().slice(0, 10);
  const dateParam = event.url.searchParams.get("date");
  const dateDefaut =
    dateParam && dateIsoValide(dateParam) && dateParam.startsWith(mois)
      ? dateParam
      : mois === aujourdHui.slice(0, 7)
        ? aujourdHui
        : premier;

  return { tNav,
    t: traductionsPrix(langue),
    langue,
    vide: false,
    mois,
    moisLibelle: moisLocalise(mois, langue),
    logements: logements.map((entree) => ({ id: entree.id, nom: entree.nom })),
    logement: { id: logement.id, nom: logement.nom, code: logement.code },
    plans: plans.map((entree) => ({
      id: entree.id,
      nom: entree.nom,
      code: entree.code,
      externalRatePlanId: entree.externalRatePlanId,
      mode: entree.mode,
      ajustementPourcentage: entree.ajustementPourcentage,
      heriteRestrictions: entree.heriteRestrictions,
      priorite: entree.priorite,
      actif: entree.actif,
    })),
    planId: planTarifaireId ?? "",
    planNom: plan?.nom ?? t.tarifBase,
    jours: traductionsPrix(langue).jours,
    grille: grilleMois(mois).map((semaine) =>
      semaine.map((date) =>
        date
          ? {
              date,
              jour: date.slice(8),
              prix:
                prixParDate.get(date) === undefined
                  ? "—"
                  : formaterEuros(prixParDate.get(date)!),
              regle: restrictionParDate.get(date)
                ? decrireRestriction(restrictionParDate.get(date)!)
                : null,
              lien: `${lien(mois, logement.id, planTarifaireId)}&date=${date}`,
            }
          : null,
      ),
    ),
    tarifs: tarifs.length,
    restrictions: restrictions.length,
    cutoffJours: logement.cutoffJours ?? 0,
    bufferJours: logement.bufferJours ?? 0,
    strategiePrix: logement.strategiePrix,
    saisons: saisonsBase.map((saison) => ({
      id: saison.id,
      nom: saison.nom,
      debut: saison.debut,
      fin: saison.fin,
      prix: formaterEuros(saison.prixNuitCentimes),
      priorite: saison.priorite,
      global: saison.logementId === null,
    })),
    reglesLastMinute: reglesLastMinuteBase.map((regle) => ({
      id: regle.id,
      joursAvant: regle.joursAvant,
      remisePct: regle.remiseBp / 100,
      actif: regle.actif,
      global: regle.logementId === null,
    })),
    reglesGap: reglesGapBase.map((regle) => ({
      id: regle.id,
      nuitsMax: regle.nuitsMax,
      remisePct: regle.remiseBp / 100,
      actif: regle.actif,
      global: regle.logementId === null,
    })),
    remisesSejour: remisesSejourBase.map((regle) => ({
      id: regle.id,
      nuitsMin: regle.nuitsMin,
      remisePct: regle.remiseBp / 100,
      actif: regle.actif,
      global: regle.logementId === null,
    })),
    plancherCentimes,
    plancherEuros: plancherCentimes / 100,
    strategies: STRATEGIES_PRIX.map((code) => ({
      code,
      libelle: LIBELLES_STRATEGIE_PRIX[code],
      description: DESCRIPTIONS_STRATEGIE_PRIX[code],
      ajustement: AJUSTEMENT_STRATEGIE_PRIX[code],
    })),
    dateDefaut,
    precedent: lien(decalerMois(mois, -1), logement.id, planTarifaireId),
    suivant: lien(decalerMois(mois, 1), logement.id, planTarifaireId),
    courant: lien(moisCourant(), logement.id, planTarifaireId),
    ok: event.url.searchParams.get("ok"),
    erreur: event.url.searchParams.get("erreur"),
    prix: event.url.searchParams.get("prix"),
  };
};

export const actions = {
  strategie: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const logementId = texte(donnees, "logementId");
    const planId = texte(donnees, "planId") || null;
    const moisParam = texte(donnees, "mois");
    const mois = moisValide(moisParam) ? moisParam : moisCourant();
    const strategie = texte(donnees, "strategiePrix");

    if (!strategiePrixValide(strategie)) {
      return echecSaisie(donnees, "strategie");
    }

    try {
      exigerGestionLogement(
        await perimetreDeSession(session, tenantId),
        logementId,
      );
      const logement = await new DrizzleLogementRepository().definirStrategiePrix(
        tenantId,
        logementId,
        strategie,
      );
      if (!logement) {
        return echecSaisie(donnees, "logement");
      }

      let prixAppliques = 0;
      if (texte(donnees, "appliquerAuxPrix") === "oui") {
        const jours = joursDuMois(mois);
        const premier = jours[0]!;
        const dernier = jours[jours.length - 1]!;
        const existants = await new DrizzleTarifRepository().listerParMois(
          tenantId,
          logementId,
          premier,
          dernier,
          planId,
        );
        if (existants.length > 0) {
          await new DrizzleTarifRepository().definirPlusieurs(
            existants.map((tarif) => ({
              tenantId,
              logementId,
              planTarifaireId: tarif.planTarifaireId,
              date: tarif.date,
              prixCentimes: appliquerStrategiePrix(
                tarif.prixCentimes,
                strategie,
              ),
              source: "strategie",
            })),
          );
          prixAppliques = existants.length;
        }
      }

      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "logement.strategie_prix",
          cible: logement.id,
          ref: strategie,
          payload: {
            strategie,
            ajustement: AJUSTEMENT_STRATEGIE_PRIX[strategie],
            prixAppliques,
            mois,
          },
        }),
      );
      planifierSyncFournisseur(tenantId, logementId);
      redirect(
        303,
        `${lien(mois, logementId, planId)}&ok=strategie&prix=${prixAppliques}`,
      );
    } catch (error) {
      if (isRedirect(error)) throw error;
      logErreur("prix.strategie", error, { tenantId, logementId, strategie });
      return echecSaisie(donnees, "inattendu", { statut: 500 });
    }
  },

  definir: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const logementId = texte(donnees, "logementId");
    const planId = texte(donnees, "planId") || null;
    const date = texte(donnees, "date");
    const mois = date.slice(0, 7);
    const prixCentimes = centimesDepuisSaisie(texte(donnees, "prixEuros"));
    const supplementSaisi = texte(donnees, "prixParPersonneEuros").trim();
    const supplementCentimes = supplementSaisi
      ? centimesDepuisSaisie(supplementSaisi)
      : null;
    const personnesIncluses = Number(texte(donnees, "personnesIncluses") || "2");

    if (prixCentimes === null || (supplementSaisi && supplementCentimes === null)) {
      return echecSaisie(donnees, "prix");
    }

    try {
      exigerGestionLogement(
        await perimetreDeSession(session, tenantId),
        logementId,
      );
      const logement = await new DrizzleLogementRepository().trouverParId(
        tenantId,
        logementId,
      );
      if (!logement) {
        return echecSaisie(donnees, "logement");
      }
      const plan = await planDuFormulaire(donnees, tenantId, logementId, traductionsPrix(langueRequete(event)).planIntrouvable);

      const tarif = await new DefinirPrixJour(new DrizzleTarifRepository()).executer({
        tenantId,
        logementId,
        planTarifaireId: plan?.id ?? null,
        date,
        prixCentimes,
        prixParPersonneCentimes: supplementCentimes,
        personnesIncluses,
      });

      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "tarif.definir",
          cible: logement.id,
          ref: tarif.date,
          payload: {
            prixCentimes: tarif.prixCentimes,
            prixParPersonneCentimes: tarif.prixParPersonneCentimes,
            personnesIncluses: tarif.personnesIncluses,
            source: tarif.source,
            planTarifaireId: plan?.id ?? null,
          },
        }),
      );
      planifierSyncFournisseur(tenantId, logementId);
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (error instanceof ErreurMetier) {
        return echecSaisie(donnees, error.message);
      }
      logErreur("prix.definir", error, { tenantId, logementId, date });
      return echecSaisie(donnees, "inattendu", { statut: 500 });
    }

    redirect(
      303,
      `${lien(mois, logementId, planId)}&ok=${encodeURIComponent(date)}`,
    );
  },

  definirPrixPlage: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const logementId = texte(donnees, "logementId");
    const planId = texte(donnees, "planId") || null;
    const dateDebut = texte(donnees, "dateDebutPrix");
    const dateFin = texte(donnees, "dateFinPrix");
    const mois = dateDebut.slice(0, 7) || moisCourant();
    const prixCentimes = centimesDepuisSaisie(texte(donnees, "prixPlageEuros"));
    const supplementPlageSaisi = texte(donnees, "prixParPersonnePlageEuros").trim();
    const supplementPlageCentimes = supplementPlageSaisi
      ? centimesDepuisSaisie(supplementPlageSaisi)
      : null;
    const personnesInclusesPlage = Number(
      texte(donnees, "personnesInclusesPlage") || "2",
    );
    const joursSemaine = donnees.getAll("joursSemaine").map(Number);

    if (
      prixCentimes === null ||
      (supplementPlageSaisi && supplementPlageCentimes === null)
    ) {
      return echecSaisie(donnees, "prix");
    }

    try {
      exigerGestionLogement(
        await perimetreDeSession(session, tenantId),
        logementId,
      );
      const logement = await new DrizzleLogementRepository().trouverParId(
        tenantId,
        logementId,
      );
      if (!logement) {
        return echecSaisie(donnees, "logement");
      }
      const plan = await planDuFormulaire(donnees, tenantId, logementId, traductionsPrix(langueRequete(event)).planIntrouvable);
      const resultat = await new DefinirPrixPlage(
        new DrizzleTarifRepository(),
      ).executer({
        tenantId,
        logementId,
        planTarifaireId: plan?.id ?? null,
        dateDebut,
        dateFin,
        joursSemaine,
        prixCentimes,
        prixParPersonneCentimes: supplementPlageCentimes,
        personnesIncluses: personnesInclusesPlage,
      });
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "tarif.plage",
          cible: logement.id,
          ref: `${dateDebut}/${dateFin}`,
          payload: {
            prixCentimes,
            prixParPersonneCentimes: supplementPlageCentimes,
            personnesIncluses: personnesInclusesPlage,
            dates: resultat.dates.length,
            joursSemaine,
            planTarifaireId: plan?.id ?? null,
          },
        }),
      );
      planifierSyncFournisseur(tenantId, logementId);
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (error instanceof ErreurMetier) {
        return echecSaisie(donnees, error.message);
      }
      logErreur("prix.plage", error, {
        tenantId,
        logementId,
        dateDebut,
        dateFin,
      });
      return echecSaisie(donnees, "inattendu", { statut: 500 });
    }

    redirect(303, `${lien(mois, logementId, planId)}&ok=prix-plage`);
  },

  definirCutoff: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const logementId = texte(donnees, "logementId");
    const planId = texte(donnees, "planId") || null;
    const moisParam = texte(donnees, "mois");
    const mois = moisValide(moisParam) ? moisParam : moisCourant();
    const valeur = texte(donnees, "cutoffJours");
    const jours = valeur === "" ? 0 : Number(valeur);

    if (!Number.isInteger(jours) || jours < 0 || jours > 365) {
      return echecSaisie(donnees, "cutoff");
    }

    try {
      exigerGestionLogement(
        await perimetreDeSession(session, tenantId),
        logementId,
      );
      const logement = await new DrizzleLogementRepository().definirCutoff(
        tenantId,
        logementId,
        jours,
      );
      if (!logement) {
        return echecSaisie(donnees, "logement");
      }
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "logement.cutoff",
          cible: logement.id,
          ref: String(jours),
          payload: { cutoffJours: jours },
        }),
      );
      planifierSyncFournisseur(tenantId, logementId);
    } catch (error) {
      if (isRedirect(error)) throw error;
      logErreur("prix.cutoff", error, { tenantId, logementId });
      return echecSaisie(donnees, "inattendu", { statut: 500 });
    }

    redirect(303, `${lien(mois, logementId, planId)}&ok=cutoff`);
  },

  definirBuffer: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const logementId = texte(donnees, "logementId");
    const planId = texte(donnees, "planId") || null;
    const moisParam = texte(donnees, "mois");
    const mois = moisValide(moisParam) ? moisParam : moisCourant();
    const valeur = texte(donnees, "bufferJours");
    const jours = valeur === "" ? 0 : Number(valeur);

    if (!Number.isInteger(jours) || jours < 0 || jours > 7) {
      return echecSaisie(donnees, "buffer");
    }

    try {
      exigerGestionLogement(
        await perimetreDeSession(session, tenantId),
        logementId,
      );
      const logement = await new DrizzleLogementRepository().definirBuffer(
        tenantId,
        logementId,
        jours,
      );
      if (!logement) {
        return echecSaisie(donnees, "logement");
      }
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "logement.buffer",
          cible: logement.id,
          ref: String(jours),
          payload: { bufferJours: jours },
        }),
      );
      planifierSyncFournisseur(tenantId, logementId);
    } catch (error) {
      if (isRedirect(error)) throw error;
      logErreur("prix.buffer", error, { tenantId, logementId });
      return echecSaisie(donnees, "inattendu", { statut: 500 });
    }

    redirect(303, `${lien(mois, logementId, planId)}&ok=buffer`);
  },

  restriction: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const t = traductionsPrix(langueRequete(event));
    const logementId = texte(donnees, "logementId");
    const planId = texte(donnees, "planId") || null;
    const date = texte(donnees, "dateRegle");
    const dateFin = texte(donnees, "dateFinRegle");
    const joursSemaine = donnees.getAll("joursSemaine").map(Number);
    const mois = date.slice(0, 7);
    if (
      joursSemaine.some(
        (jour) => !Number.isInteger(jour) || jour < 1 || jour > 7,
      )
    ) {
      return echecSaisie(donnees, t.joursSemaineInvalides);
    }
    const supprimer = texte(donnees, "supprimer") === "1";
    const valeurs = supprimer
      ? {
          sejourMin: null,
          sejourMax: null,
          arriveeAutorisee: null,
          departAutorisee: null,
          stopSell: null,
        }
      : {
          sejourMin: entierOuNull(texte(donnees, "sejourMin")),
          sejourMax: entierOuNull(texte(donnees, "sejourMax")),
          arriveeAutorisee: booleenOuNull(texte(donnees, "arriveeAutorisee")),
          departAutorisee: booleenOuNull(texte(donnees, "departAutorisee")),
          stopSell: booleenOuNull(texte(donnees, "stopSell")),
        };
    let supprimee = supprimer;

    try {
      exigerGestionLogement(
        await perimetreDeSession(session, tenantId),
        logementId,
      );
      const logement = await new DrizzleLogementRepository().trouverParId(
        tenantId,
        logementId,
      );
      if (!logement) {
        return echecSaisie(donnees, "logement");
      }
      const plan = await planDuFormulaire(donnees, tenantId, logementId, t.planIntrouvable);

      const repository = new DrizzleRestrictionSejourRepository();
      if (dateFin) {
        const resultat = await new DefinirPlageRestrictions(
          repository,
        ).executer({
          tenantId,
          logementId,
          planTarifaireId: plan?.id ?? null,
          dateDebut: date,
          dateFin,
          joursSemaine,
          ...valeurs,
        });
        supprimee = resultat.supprimees > 0;
        await withTenant(tenantId, (tx) =>
          tx.insert(auditLogs).values({
            tenantId,
            qui: session.user.email,
            action: supprimee ? "restriction.supprimer" : "restriction.definir",
            cible: logement.id,
            ref: `${date}/${dateFin}`,
            payload: {
              ...valeurs,
              joursSemaine,
              dates: resultat.dates.length,
              planTarifaireId: plan?.id ?? null,
            },
          }),
        );
      } else {
        const restriction = await new DefinirRestrictionSejour(
          repository,
        ).executer({
          tenantId,
          logementId,
          planTarifaireId: plan?.id ?? null,
          date,
          ...valeurs,
        });
        supprimee = restriction === null;
        await withTenant(tenantId, (tx) =>
          tx.insert(auditLogs).values({
            tenantId,
            qui: session.user.email,
            action: supprimee
              ? "restriction.supprimer"
              : "restriction.definir",
            cible: logement.id,
            ref: date,
            payload: { ...valeurs, planTarifaireId: plan?.id ?? null },
          }),
        );
      }
      planifierSyncFournisseur(tenantId, logementId);
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (error instanceof ErreurMetier) {
        return echecSaisie(donnees, error.message);
      }
      logErreur("prix.restriction", error, { tenantId, logementId, date });
      return echecSaisie(donnees, "inattendu", { statut: 500 });
    }

    const ok = dateFin
      ? supprimee
        ? "restriction-supprimee-plage"
        : "restriction-plage"
      : supprimee
        ? "restriction-supprimee"
        : "restriction";
    redirect(303, `${lien(mois, logementId, planId)}&ok=${ok}`);
  },

  creerPlan: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const logementId = texte(donnees, "logementId");
    const moisParam = texte(donnees, "mois");
    const mois = moisValide(moisParam) ? moisParam : moisCourant();
    const nom = texte(donnees, "nom");
    const code = texte(donnees, "code").toLowerCase();
    const externalRatePlanId =
      texte(donnees, "externalRatePlanId") || null;
    const mode = texte(donnees, "mode") || "independant";
    const ajustementPourcentage = Number(
      texte(donnees, "ajustementPourcentage") || "0",
    );
    const heriteRestrictions =
      texte(donnees, "heriteRestrictions") === "true" ||
      donnees.get("heriteRestrictions") === "on";
    const priorite = Number(texte(donnees, "priorite") || "0");

    if (
      !nomPlanValide(nom) ||
      !codePlanValide(code) ||
      !modePlanValide(mode) ||
      !ajustementPlanValide(ajustementPourcentage) ||
      !prioritePlanValide(priorite)
    ) {
      return echecSaisie(donnees, "plan");
    }

    try {
      exigerGestionLogement(
        await perimetreDeSession(session, tenantId),
        logementId,
      );
      const logement = await new DrizzleLogementRepository().trouverParId(
        tenantId,
        logementId,
      );
      if (!logement) {
        return echecSaisie(donnees, "logement");
      }
      const plan = await new DrizzlePlanTarifaireRepository().creer({
        tenantId,
        logementId,
        nom,
        code,
        externalRatePlanId,
        mode,
        ajustementPourcentage,
        heriteRestrictions,
        priorite,
      });
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "plan.creer",
          cible: plan.id,
          ref: plan.code,
          payload: {
            logementId,
            nom: plan.nom,
            externalRatePlanId: plan.externalRatePlanId,
            mode: plan.mode,
            ajustementPourcentage: plan.ajustementPourcentage,
            heriteRestrictions: plan.heriteRestrictions,
            priorite: plan.priorite,
          },
        }),
      );
      planifierSyncFournisseur(tenantId, logementId);
      redirect(303, `${lien(mois, logementId, plan.id)}&ok=plan-cree`);
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (error instanceof ErreurMetier) {
        return echecSaisie(donnees, error.message);
      }
      logErreur("prix.creer-plan", error, { tenantId, logementId });
      return echecSaisie(donnees, "inattendu", { statut: 500 });
    }
  },

  modifierPlan: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const logementId = texte(donnees, "logementId");
    const planId = texte(donnees, "planId");
    const moisParam = texte(donnees, "mois");
    const mois = moisValide(moisParam) ? moisParam : moisCourant();

    try {
      exigerGestionLogement(
        await perimetreDeSession(session, tenantId),
        logementId,
      );
      const plan = await planDuFormulaire(donnees, tenantId, logementId, traductionsPrix(langueRequete(event)).planIntrouvable);
      if (!plan) {
        return echecSaisie(donnees, "plan");
      }
      const nom = texte(donnees, "nom");
      const externalRatePlanId =
        texte(donnees, "externalRatePlanId") || null;
      const mode = texte(donnees, "mode") || plan.mode;
      const ajustementPourcentage = Number(
        texte(donnees, "ajustementPourcentage") || "0",
      );
      const heriteRestrictions =
        texte(donnees, "heriteRestrictions") === "true" ||
        donnees.get("heriteRestrictions") === "on";
      const priorite = Number(texte(donnees, "priorite") || "0");
      if (
        !nomPlanValide(nom) ||
        !modePlanValide(mode) ||
        !ajustementPlanValide(ajustementPourcentage) ||
        !prioritePlanValide(priorite)
      ) {
        return echecSaisie(donnees, "plan");
      }
      await new DrizzlePlanTarifaireRepository().mettreAJour(
        tenantId,
        plan.id,
        {
          nom,
          externalRatePlanId,
          mode,
          ajustementPourcentage,
          heriteRestrictions,
          priorite,
        },
      );
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "plan.modifier",
          cible: plan.id,
          ref: plan.code,
          payload: {
            nom,
            externalRatePlanId,
            mode,
            ajustementPourcentage,
            heriteRestrictions,
            priorite,
          },
        }),
      );
      planifierSyncFournisseur(tenantId, logementId);
      redirect(303, `${lien(mois, logementId, plan.id)}&ok=plan-modifie`);
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (error instanceof ErreurMetier) {
        return echecSaisie(donnees, error.message);
      }
      logErreur("prix.modifier-plan", error, { tenantId, logementId, planId });
      return echecSaisie(donnees, "inattendu", { statut: 500 });
    }
  },

  basculerPlan: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const logementId = texte(donnees, "logementId");
    const planId = texte(donnees, "planId");
    const moisParam = texte(donnees, "mois");
    const mois = moisValide(moisParam) ? moisParam : moisCourant();
    const actif = texte(donnees, "actif") === "1";

    try {
      exigerGestionLogement(
        await perimetreDeSession(session, tenantId),
        logementId,
      );
      const plan = await planDuFormulaire(donnees, tenantId, logementId, traductionsPrix(langueRequete(event)).planIntrouvable);
      if (!plan) {
        return echecSaisie(donnees, "plan");
      }
      await new DrizzlePlanTarifaireRepository().mettreAJour(
        tenantId,
        plan.id,
        { actif: !actif },
      );
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "plan.basculer",
          cible: plan.id,
          ref: plan.code,
          payload: { actif: !actif },
        }),
      );
      planifierSyncFournisseur(tenantId, logementId);
      redirect(303, `${lien(mois, logementId, plan.id)}&ok=plan-modifie`);
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (error instanceof ErreurMetier) {
        return echecSaisie(donnees, error.message);
      }
      logErreur("prix.basculer-plan", error, { tenantId, logementId, planId });
      return echecSaisie(donnees, "inattendu", { statut: 500 });
    }
  },

  supprimerPlan: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const logementId = texte(donnees, "logementId");
    const planId = texte(donnees, "planId");
    const moisParam = texte(donnees, "mois");
    const mois = moisValide(moisParam) ? moisParam : moisCourant();

    // Deux étapes (FR-039) : sans `confirmation`, le plan est conservé.
    exigerConfirmation(donnees, {
      action: "supprimerPlan",
      retour: lien(mois, logementId),
      cible: planId,
    });

    try {
      exigerGestionLogement(
        await perimetreDeSession(session, tenantId),
        logementId,
      );
      const plan = await planDuFormulaire(donnees, tenantId, logementId, traductionsPrix(langueRequete(event)).planIntrouvable);
      if (!plan) {
        return echecSaisie(donnees, "plan");
      }
      await new DrizzlePlanTarifaireRepository().supprimer(tenantId, plan.id);
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "plan.supprimer",
          cible: plan.id,
          ref: plan.code,
          payload: { nom: plan.nom },
        }),
      );
      planifierSyncFournisseur(tenantId, logementId);
      redirect(303, `${lien(mois, logementId)}&ok=plan-supprime`);
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (error instanceof ErreurMetier) {
        return echecSaisie(donnees, error.message);
      }
      logErreur("prix.supprimer-plan", error, { tenantId, logementId, planId });
      return echecSaisie(donnees, "inattendu", { statut: 500 });
    }
  },
  gap: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const logementId = texte(donnees, "logementId");
    const moisParam = texte(donnees, "mois");
    const mois = moisValide(moisParam) ? moisParam : moisCourant();
    const nuitsMax = entierOuNull(texte(donnees, "nuitsMax"));
    const remisePct = entierOuNull(texte(donnees, "remisePct"));
    const global = donnees.get("global") === "on";
    if (
      nuitsMax === null ||
      nuitsMax < 1 ||
      nuitsMax > 14 ||
      remisePct === null ||
      remisePct <= 0 ||
      remisePct > 90
    ) {
      return echecSaisie(
        donnees,
        "gap",
      );
    }
    try {
      exigerGestionLogement(
        await perimetreDeSession(session, tenantId),
        logementId,
      );
      const regle = await new DrizzleTarificationRepository().creerRegleGap({
        tenantId,
        logementId: global ? null : logementId,
        nuitsMax,
        remiseBp: remisePct * 100,
      });
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "prix.gap.creer",
          cible: regle.id,
          payload: { nuitsMax, remiseBp: remisePct * 100, global },
        }),
      );
      planifierSyncFournisseur(tenantId, logementId);
      redirect(303, `${lien(mois, logementId)}&ok=gap`);
    } catch (error) {
      if (isRedirect(error)) throw error;
      logErreur("prix.gap", error, { tenantId, logementId });
      return echecSaisie(donnees, "inattendu", { statut: 500 });
    }
  },

  supprimerGap: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const t = traductionsPrix(langueRequete(event));
    const logementId = texte(donnees, "logementId");
    const regleId = texte(donnees, "regleId");
    const moisParam = texte(donnees, "mois");
    const mois = moisValide(moisParam) ? moisParam : moisCourant();
    exigerConfirmation(donnees, {
      action: "supprimerGap",
      retour: lien(mois, logementId),
      cible: regleId,
    });
    try {
      exigerGestionLogement(
        await perimetreDeSession(session, tenantId),
        logementId,
      );
      const supprimee = await new DrizzleTarificationRepository().supprimerRegleGap(
        tenantId,
        regleId,
      );
      if (!supprimee) return echecSaisie(donnees, t.regleIntrouvable);
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "prix.gap.supprimer",
          cible: regleId,
        }),
      );
      planifierSyncFournisseur(tenantId, logementId);
      redirect(303, `${lien(mois, logementId)}&ok=gap-supprime`);
    } catch (error) {
      if (isRedirect(error)) throw error;
      logErreur("prix.supprimer-gap", error, { tenantId, logementId });
      return echecSaisie(donnees, "inattendu", { statut: 500 });
    }
  },

  remiseSejour: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const logementId = texte(donnees, "logementId");
    const moisParam = texte(donnees, "mois");
    const mois = moisValide(moisParam) ? moisParam : moisCourant();
    const nuitsMin = entierOuNull(texte(donnees, "nuitsMin"));
    const remisePct = entierOuNull(texte(donnees, "remisePct"));
    const global = donnees.get("global") === "on";
    if (
      nuitsMin === null ||
      nuitsMin < 2 ||
      nuitsMin > 60 ||
      remisePct === null ||
      remisePct <= 0 ||
      remisePct > 90
    ) {
      return echecSaisie(
        donnees,
        "remise",
      );
    }
    try {
      exigerGestionLogement(
        await perimetreDeSession(session, tenantId),
        logementId,
      );
      const regle =
        await new DrizzleTarificationRepository().creerRemiseSejour({
          tenantId,
          logementId: global ? null : logementId,
          nuitsMin,
          remiseBp: remisePct * 100,
        });
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "prix.remise_sejour.creer",
          cible: regle.id,
          payload: { nuitsMin, remiseBp: remisePct * 100, global },
        }),
      );
      redirect(303, `${lien(mois, logementId)}&ok=remise`);
    } catch (error) {
      if (isRedirect(error)) throw error;
      logErreur("prix.remise-sejour", error, { tenantId, logementId });
      return echecSaisie(donnees, "inattendu", { statut: 500 });
    }
  },

  supprimerRemise: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const t = traductionsPrix(langueRequete(event));
    const logementId = texte(donnees, "logementId");
    const regleId = texte(donnees, "regleId");
    const moisParam = texte(donnees, "mois");
    const mois = moisValide(moisParam) ? moisParam : moisCourant();
    exigerConfirmation(donnees, {
      action: "supprimerRemise",
      retour: lien(mois, logementId),
      cible: regleId,
    });
    try {
      exigerGestionLogement(
        await perimetreDeSession(session, tenantId),
        logementId,
      );
      const supprimee =
        await new DrizzleTarificationRepository().supprimerRemiseSejour(
          tenantId,
          regleId,
        );
      if (!supprimee) return echecSaisie(donnees, t.regleIntrouvable);
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "prix.remise_sejour.supprimer",
          cible: regleId,
        }),
      );
      redirect(303, `${lien(mois, logementId)}&ok=remise-supprimee`);
    } catch (error) {
      if (isRedirect(error)) throw error;
      logErreur("prix.supprimer-remise", error, { tenantId, logementId });
      return echecSaisie(donnees, "inattendu", { statut: 500 });
    }
  },

  plancher: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const logementId = texte(donnees, "logementId");
    const moisParam = texte(donnees, "mois");
    const mois = moisValide(moisParam) ? moisParam : moisCourant();
    const plancherCentimes = centimesDepuisSaisie(
      texte(donnees, "plancherEuros"),
    );
    if (plancherCentimes === null || plancherCentimes < 0) {
      return echecSaisie(donnees, "plancher");
    }
    try {
      exigerGestionLogement(
        await perimetreDeSession(session, tenantId),
        logementId,
      );
      await new DrizzleTarificationRepository().definirPlancher(
        tenantId,
        logementId,
        plancherCentimes,
      );
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "prix.plancher",
          cible: logementId,
          payload: { plancherCentimes },
        }),
      );
      planifierSyncFournisseur(tenantId, logementId);
      redirect(303, `${lien(mois, logementId)}&ok=plancher`);
    } catch (error) {
      if (isRedirect(error)) throw error;
      logErreur("prix.plancher", error, { tenantId, logementId });
      return echecSaisie(donnees, "inattendu", { statut: 500 });
    }
  },

  saison: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const logementId = texte(donnees, "logementId");
    const moisParam = texte(donnees, "mois");
    const mois = moisValide(moisParam) ? moisParam : moisCourant();
    const nom = texte(donnees, "saisonNom");
    const debut = texte(donnees, "saisonDebut");
    const fin = texte(donnees, "saisonFin");
    const prixNuitCentimes = centimesDepuisSaisie(
      texte(donnees, "saisonPrixEuros"),
    );
    const priorite = entierOuNull(texte(donnees, "saisonPriorite")) ?? 0;
    const global = donnees.get("global") === "on";

    if (
      nom.length < 2 ||
      nom.length > 80 ||
      !dateIsoValide(debut) ||
      !dateIsoValide(fin) ||
      fin <= debut ||
      prixNuitCentimes === null ||
      prixNuitCentimes <= 0 ||
      priorite < 0 ||
      priorite > 1_000
    ) {
      return echecSaisie(donnees, "saison");
    }

    try {
      exigerGestionLogement(
        await perimetreDeSession(session, tenantId),
        logementId,
      );
      const saison = await new DrizzleTarificationRepository().creerSaison({
        tenantId,
        logementId: global ? null : logementId,
        nom,
        debut,
        fin,
        prixNuitCentimes,
        priorite,
      });
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "prix.saison.creer",
          cible: saison.id,
          ref: `${debut}..${fin}`,
          payload: { nom, prixNuitCentimes, priorite, global },
        }),
      );
      planifierSyncFournisseur(tenantId, logementId);
      redirect(303, `${lien(mois, logementId)}&ok=saison`);
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (error instanceof ErreurMetier) return echecSaisie(donnees, error.message);
      logErreur("prix.saison", error, { tenantId, logementId });
      return echecSaisie(donnees, "inattendu", { statut: 500 });
    }
  },

  supprimerSaison: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const t = traductionsPrix(langueRequete(event));
    const logementId = texte(donnees, "logementId");
    const saisonId = texte(donnees, "saisonId");
    const moisParam = texte(donnees, "mois");
    const mois = moisValide(moisParam) ? moisParam : moisCourant();
    exigerConfirmation(donnees, {
      action: "supprimerSaison",
      retour: lien(mois, logementId),
      cible: saisonId,
    });

    try {
      exigerGestionLogement(
        await perimetreDeSession(session, tenantId),
        logementId,
      );
      const supprimee = await new DrizzleTarificationRepository().supprimerSaison(
        tenantId,
        saisonId,
      );
      if (!supprimee) return echecSaisie(donnees, t.saisonIntrouvable);
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "prix.saison.supprimer",
          cible: saisonId,
        }),
      );
      planifierSyncFournisseur(tenantId, logementId);
      redirect(303, `${lien(mois, logementId)}&ok=saison-supprimee`);
    } catch (error) {
      if (isRedirect(error)) throw error;
      logErreur("prix.supprimer-saison", error, { tenantId, logementId });
      return echecSaisie(donnees, "inattendu", { statut: 500 });
    }
  },

  lastMinute: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const logementId = texte(donnees, "logementId");
    const moisParam = texte(donnees, "mois");
    const mois = moisValide(moisParam) ? moisParam : moisCourant();
    const joursAvant = entierOuNull(texte(donnees, "joursAvant"));
    const remisePct = entierOuNull(texte(donnees, "remisePct"));
    const global = donnees.get("global") === "on";

    if (
      joursAvant === null ||
      joursAvant < 0 ||
      joursAvant > 60 ||
      remisePct === null ||
      remisePct <= 0 ||
      remisePct > 90
    ) {
      return echecSaisie(
        donnees,
        "last-minute",
      );
    }

    try {
      exigerGestionLogement(
        await perimetreDeSession(session, tenantId),
        logementId,
      );
      const regle = await new DrizzleTarificationRepository().creerRegleLastMinute(
        {
          tenantId,
          logementId: global ? null : logementId,
          joursAvant,
          remiseBp: remisePct * 100,
        },
      );
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "prix.last_minute.creer",
          cible: regle.id,
          payload: { joursAvant, remiseBp: remisePct * 100, global },
        }),
      );
      planifierSyncFournisseur(tenantId, logementId);
      redirect(303, `${lien(mois, logementId)}&ok=last-minute`);
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (error instanceof ErreurMetier) return echecSaisie(donnees, error.message);
      logErreur("prix.last-minute", error, { tenantId, logementId });
      return echecSaisie(donnees, "inattendu", { statut: 500 });
    }
  },

  supprimerLastMinute: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const t = traductionsPrix(langueRequete(event));
    const logementId = texte(donnees, "logementId");
    const regleId = texte(donnees, "regleId");
    const moisParam = texte(donnees, "mois");
    const mois = moisValide(moisParam) ? moisParam : moisCourant();
    exigerConfirmation(donnees, {
      action: "supprimerLastMinute",
      retour: lien(mois, logementId),
      cible: regleId,
    });

    try {
      exigerGestionLogement(
        await perimetreDeSession(session, tenantId),
        logementId,
      );
      const supprimee =
        await new DrizzleTarificationRepository().supprimerRegleLastMinute(
          tenantId,
          regleId,
        );
      if (!supprimee) return echecSaisie(donnees, t.regleIntrouvable);
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "prix.last_minute.supprimer",
          cible: regleId,
        }),
      );
      planifierSyncFournisseur(tenantId, logementId);
      redirect(303, `${lien(mois, logementId)}&ok=last-minute-supprime`);
    } catch (error) {
      if (isRedirect(error)) throw error;
      logErreur("prix.supprimer-last-minute", error, { tenantId, logementId });
      return echecSaisie(donnees, "inattendu", { statut: 500 });
    }
  },
} satisfies Actions;
