/**
 * T510 — Écran /hote/rapports : filtres, KPIs, mix canal, alertes, exports.
 *
 * Les calculs de période vivent dans `domain/statistiques.ts` : séjours
 * découpés à la nuit, CA proratisé, nuits bloquées retirées du disponible,
 * comparaison avec la période précédente. L'écran ne fait qu'assembler.
 *
 * Les alertes T509 (`construireAlertesReleves`) restent branchées sur les
 * données réelles du tenant : impayés depuis les échéances en retard, marges
 * négatives depuis les mandats actifs.
 *
 * Spec 011 (T030) : le `load` historique (complexité 288) est découpé —
 * chargement SQL ici, calculs purs dans `domain/rapports-calculs.ts`,
 * présentation dans `domain/rapports-presentation.ts`. Formules inchangées.
 */
import {
  ajouterJours,
  dateIsoValide,
  decalerMois,
  joursDuMois,
  moisCourant,
  moisValide,
  nuitsEntre,
} from "@/domain/calendrier";
import {
  construireAlertesKpi,
  construireAlertesReleves,
} from "@/domain/alertes-releve";
import { LIBELLES_SOURCE_AVIS } from "@/domain/avis";
import { filtrerParPerimetre } from "@/domain/perimetre";
import {
  CRITERES_QUESTIONNAIRE,
  LIBELLES_CRITERE,
} from "@/domain/questionnaire";
import { calculerMixCanal } from "@/domain/releve-proprietaire";
import {
  calculerBlocDemande,
  calculerBlocExploitation,
  calculerBlocQualite,
  calculerCalendrierOccupation,
  calculerCoutsExtras,
  calculerEncaissement,
  calculerIndicateursKpi,
  calculerLignesReleve,
  calculerParZone,
  calculerTaxeSejourAttendue,
  calculerTotauxEtClassement,
  calculerTresorerie,
  canalDepuisSource,
  construireImpayesAlertes,
  filtrerAucunOuDans,
  filtrerPerimetreRapports,
  filtrerReservationsPickup,
  moyenne,
  nombreMoisPourPeriode,
  resumerPickup7,
  versBlocageStat,
  versReservationStat,
} from "@/domain/rapports-calculs";
import {
  construireFormateurs,
  construireLiensPeriode,
  debutSeriePour,
  demandeDepuisParametres,
  joursSemaineLibelles,
  libellePeriode as libellePeriodeFn,
  lienComparaison as lienComparaisonFn,
  lienOnglet as lienOngletFn,
  ongletValide,
  texteVariation as texteVariationFn,
  type ContexteLiens,
  type OngletRapports,
  buildSectionPerformance,
  buildSectionDemande,
  buildSectionExploitation,
} from "@/domain/rapports-presentation";
import {
  bornesPeriode,
  calculerIndicateurs,
  comparerValeurs,
  montantProratise,
  panierMoyenParVoyageur,
  periodeComparaison as bornesComparaison,
  resumeBlocages,
  serieIndicateurs,
  statutCompteDansStatistiques,
  typePeriodeValide,
  type DemandePeriode,
  type ModeComparaison,
  type TypePeriode,
} from "@/domain/statistiques";
import { DrizzleBlocageRepository } from "@/infrastructure/db/repositories/blocage-repository";
import { DrizzleRapportsRepository } from "@/infrastructure/db/repositories/rapports-repository";
import { DrizzleReservationRepository } from "@/infrastructure/db/repositories/reservation-repository";
import { DrizzleEcheancesPaiementRepository } from "@/infrastructure/db/repositories/echeances-paiement-repository";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { DrizzleSuiviRepository } from "@/infrastructure/db/repositories/suivi-repository";
import { DrizzleTicketRepository } from "@/infrastructure/db/repositories/ticket-repository";
import { DrizzleFilsVoyageurRepository } from "@/infrastructure/db/repositories/fils-voyageur-repository";
import { DrizzleDemandeSejourRepository } from "@/infrastructure/db/repositories/demande-sejour-repository";
import { DrizzleMenagesRepository } from "@/infrastructure/db/repositories/menages-repository";
import { DrizzleDepenseRepository } from "@/infrastructure/db/repositories/depense-repository";
import { DrizzleFactureRepository } from "@/infrastructure/db/repositories/facture-repository";
import { DrizzlePaiementRepository } from "@/infrastructure/db/repositories/paiement-repository";
import { DrizzleCautionRepository } from "@/infrastructure/db/repositories/caution-repository";
import { DrizzleAvisRepository } from "@/infrastructure/db/repositories/avis-repository";
import { DrizzleFichesPoliceRepository } from "@/infrastructure/db/repositories/fiches-police-repository";
import { DrizzleSinistresRepository } from "@/infrastructure/db/repositories/sinistres-repository";
import { DrizzleEtatsDesLieuxRepository } from "@/infrastructure/db/repositories/etats-des-lieux-repository";
import { DrizzleConsommablesRepository } from "@/infrastructure/db/repositories/consommables-repository";
import { DrizzleEntretiensRepository } from "@/infrastructure/db/repositories/entretiens-repository";
import { DrizzleObjetsTrouvesRepository } from "@/infrastructure/db/repositories/objets-trouves-repository";
import { DrizzleMissionRepository } from "@/infrastructure/db/repositories/mission-repository";
import { DrizzleAccesSerrureRepository } from "@/infrastructure/db/repositories/guides-repository";
import { CalculerScoresIntervenants } from "@/application/use-cases/score-intervenant";
import { DrizzleScoreIntervenantRepository } from "@/infrastructure/db/repositories/score-intervenant-repository";
import { DrizzleUserRepository } from "@/infrastructure/db/repositories/user-repository";
import { DrizzleRelanceFactureRepository } from "@/infrastructure/db/repositories/relance-facture-repository";
import { DrizzlePaiementsProprietairesRepository } from "@/infrastructure/db/repositories/paiements-proprietaires-repository";
import { DrizzleRecommandationsPrixRepository } from "@/infrastructure/db/repositories/recommandations-prix-repository";
import { DrizzleEnvoisRelevesRepository } from "@/infrastructure/db/repositories/releves-repository";
import { DrizzleImportsBanqueRepository } from "@/infrastructure/db/repositories/imports-banque-repository";
import { DrizzlePartagesRapportsRepository } from "@/infrastructure/db/repositories/partages-rapports-repository";
import { DrizzleAnnoncesConformiteRepository } from "@/infrastructure/db/repositories/annonces-conformite-repository";
import { DrizzleParametresFiscauxRepository } from "@/infrastructure/db/repositories/parametres-fiscaux-repository";
import { ObtenirParametresFiscaux } from "@/application/use-cases/parametres-fiscaux";
import { DrizzleQuestionnairesRepository } from "@/infrastructure/db/repositories/questionnaires-repository";
import { DrizzleRegistresRgpdRepository } from "@/infrastructure/db/repositories/registres-rgpd-repository";
import { DrizzleAuditRepository } from "@/infrastructure/db/repositories/audit-repository";
import { jourParis } from "@/lib/date-paris";
import { traductionsRapports } from "@/lib/i18n-rapports";
import { formaterEuros } from "@/lib/format";
import { perimetreDeSession } from "@/lib/server/perimetre";
import { fail, redirect } from "@sveltejs/kit";
import { randomBytes } from "node:crypto";
import { withTenant } from "@/infrastructure/db/client";
import { auditLogs } from "@/infrastructure/db/schema";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import type { Actions, PageServerLoad } from "./$types";
import { langueRequete } from "@/lib/server/langue";
import { resoudreFiltreZone } from "@/lib/server/filtre-zone";
import { memoiserStatistiques } from "@/lib/server/cache-statistiques";
import { construireParametresRetourPartage } from "@/lib/server/partage-rapport";
import { traductionsZones } from "@/lib/i18n-zones";
import { formaterMessage as tf } from "@/lib/i18n/message";
import { formaterAvecOptions, formaterNombreAvecOptions } from "@/lib/i18n/formater";

export type { OngletRapports };

// --- Présentation i18n/liens (helper de route, spec 011 T030) ---
// Extrait de `load` pour ramener sa complexité sous le seuil 25 : même
// contenu, même ordre. Le partage token reste lu ici (DB), les libellés
// et liens restent construits par `domain/rapports-presentation.ts`.
async function construirePresentationRapports(c: {
  langue: string;
  type: TypePeriode;
  ancre: string;
  periode: { debut: string; fin: string };
  periodeReference: unknown;
  dernierInclus: string;
  demande: DemandePeriode;
  modeComparaison: ModeComparaison;
  onglet: OngletRapports;
  suffixeZone: string;
  premierCourant: string;
  dernierCourant: string;
  url: URL;
  tenantId: string;
  avisBruts: readonly { logementId: string; note: number; reponse: string | null; repondLe: Date | null; createdAt: Date; dateExterne: string | null }[];
  idsLogements: ReadonlySet<string>;
}) {
  const { langue, type, ancre, periode, dernierInclus, demande, modeComparaison, onglet, suffixeZone, premierCourant, dernierCourant, url, tenantId, avisBruts, idsLogements } = c;
  void c.periodeReference;
    // --- i18n et présentation (domain/rapports-presentation.ts) ---
    const t = traductionsRapports(langue);

    const formatDate = (date: string) =>
      formaterAvecOptions(new Date(`${date}T12:00:00Z`), langue, {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        timeZone: "UTC",
      });

    const traduireMois = (cle: string) =>
      formaterAvecOptions(new Date(`${cle}-15T12:00:00Z`), langue, {
        month: "short",
        year: "2-digit",
      });

    const libellePeriode = libellePeriodeFn(
      type,
      ancre,
      periode,
      dernierInclus,
      formatDate,
      (d) =>
        formaterAvecOptions(d, langue, {
          month: "long",
          year: "numeric",
        }),
      { trimestre: t.trimestre, du: t.du, au: t.au },
    );

    const contexteLiens: ContexteLiens = {
      demande,
      type,
      modeComparaison,
      onglet,
      suffixeZone,
      premierCourant,
      dernierCourant,
      urlActuelle: url,
    };
    const { liensPeriode, precedent, suivant, courant, suffixeExport } =
      construireLiensPeriode(contexteLiens, periode, dernierInclus);
    const lienComparaison = (mode: ModeComparaison) =>
      lienComparaisonFn(mode, url);
    const lienOnglet = (ongletCible: OngletRapports) =>
      lienOngletFn(ongletCible, url);

    const partageToken = url.searchParams.get("partage")?.trim() ?? "";
    const partage = partageToken
      ? await new DrizzlePartagesRapportsRepository().trouverValide(
          tenantId,
          partageToken,
        )
      : null;
    const lienPartage = partage
      ? `${url.origin}/partage/${partage.token}`
      : null;

    // Semaine du lundi au dimanche, dans la langue de l'écran.
    const joursSemaine = joursSemaineLibelles((date, options) =>
      formaterAvecOptions(date, langue, options),
    );

    const formateurs = construireFormateurs(
      langue,
      (centimes) => formaterEuros(centimes),
      formaterNombreAvecOptions,
    );
    const { pourcent, pourcentPrecis, euros, nombre } = formateurs;

    const libelleComparaison =
      modeComparaison === "n-1"
        ? t.vsMemePeriodeAnDernier
        : t.vsPeriodePrecedente;

    const texteVariation = (valeur: number | null, precedent: number | null) =>
      texteVariationFn(
        valeur,
        precedent,
        libelleComparaison,
        (v, p) => comparerValeurs(v, p).ecartPourcent,
        formaterNombreAvecOptions,
        langue,
      );

    const avisTendance = Array.from({ length: 12 }, (_, index) => {
      const moisAvis = decalerMois(dernierInclus.slice(0, 7), index - 11);
      const notes = avisBruts
        .filter((avis) => {
          if (!idsLogements.has(avis.logementId)) return false;
          const date = avis.dateExterne ?? jourParis(avis.createdAt);
          return date.slice(0, 7) === moisAvis;
        })
        .map((avis) => avis.note);
      return {
        libelle: formaterAvecOptions(new Date(`${moisAvis}-15T12:00:00Z`), langue, {
          month: "short",
          year: "2-digit",
          timeZone: "UTC",
        }),
        note: notes.length > 0
          ? Math.round(
              (notes.reduce((total, note) => total + note, 0) / notes.length) *
                10,
            ) / 10
          : null,
      };
    });

  return {
    t,
    formatDate,
    traduireMois,
    libellePeriode,
    liensPeriode,
    precedent,
    suivant,
    courant,
    suffixeExport,
    lienComparaison,
    lienOnglet,
    lienPartage,
    joursSemaine,
    formateurs,
    texteVariation,
    avisTendance,
  };
}

export const load: PageServerLoad = async (event) => {
  const langue = langueRequete(event);

  const tz = traductionsZones(langue);
  const session = requireRole(event, ["admin", "hote", "comptable"]);
  const tenantId = tenantIdDeSession(session);
  const ongletParam = event.url.searchParams.get("onglet") ?? "performance";
  const onglet: OngletRapports = ongletValide(ongletParam)
    ? ongletParam
    : "performance";

  // --- Période demandée (domain/rapports-presentation.ts) ---
  const { type, ancre, demande, premierCourant, dernierCourant } =
    demandeDepuisParametres(event.url, moisCourant());

  const modeComparaison: ModeComparaison =
    event.url.searchParams.get("comparer") === "n-1"
      ? "n-1"
      : "precedente";

  const periode = bornesPeriode(demande);
  const periodeReference = bornesComparaison(demande, modeComparaison);
  const dernierInclus = ajouterJours(periode.fin, -1);
  const aujourdHui = jourParis();
  const dans90Jours = ajouterJours(aujourdHui, 90);

  const rapportsRepo = new DrizzleRapportsRepository();
  const { zones, zoneId } = await resoudreFiltreZone(event.url, tenantId);
  const suffixeZone = zoneId ? `&zone=${encodeURIComponent(zoneId)}` : "";

  // La lecture couvre la période, sa comparaison et la série de 12 mois.
  // Pour une année, la période précédente commence avant la série : on prend
  // la plus ancienne des deux bornes.
  const dernierMois = dernierInclus.slice(0, 7);
  const debutSerie = debutSeriePour(dernierMois);
  const debutLecture =
    periodeReference.debut < debutSerie
      ? periodeReference.debut
      : debutSerie;

  const [
    logementsBruts,
    reservationsSerieBrutes,
    mandatsBruts,
    impayesBruts,
    blocagesBruts,
    suiviResume,
    entonnoirSuivi,
    pagesSuivi,
    campagnesSuivi,
    ticketsBruts,
    filsBruts,
    messagesBruts,
    demandesBrutes,
    menagesBruts,
    depensesBrutes,
    facturesBrutes,
    paiementsBruts,
    cautionsBrutes,
    avisBruts,
    fichesBrutes,
    sinistresBruts,
    etatsBruts,
    consommablesBruts,
    entretiensBruts,
    objetsBruts,
    echeancesFuturesBrutes,
    relancesBrutes,
    payoutsBruts,
    recosBrutes,
    paniersBruts,
    envoisBruts,
    importsBruts,
    annoncesConformiteBrutes,
    registreRgpd,
    questionnairesBruts,
    auditFamilles,
    reservationsPickupBrutes,
    accesSerrureBrutes,
    missionsBrutes,
  ] = await Promise.all([
    new DrizzleLogementRepository().listerParTenant(tenantId, zoneId),
    rapportsRepo.listerReservationsPeriode(
      tenantId,
      debutLecture,
      periode.fin,
      zoneId,
    ),
    rapportsRepo.listerLogementsAvecMandat(tenantId, zoneId),
    new DrizzleEcheancesPaiementRepository().listerEnRetard(
      tenantId,
      periode.fin,
      zoneId,
    ),
    new DrizzleBlocageRepository().listerParMois(
      tenantId,
      debutLecture,
      periode.fin,
    ),
    memoiserStatistiques(
      `suivi:${tenantId}:${periode.debut}:${periode.fin}`,
      60_000,
      () =>
        new DrizzleSuiviRepository().resume(
          tenantId,
          `${periode.debut}T00:00:00.000Z`,
          `${dernierInclus}T23:59:59.999Z`,
        ),
    ),
    memoiserStatistiques(
      `entonnoir:${tenantId}:${periode.debut}:${periode.fin}`,
      60_000,
      () =>
        new DrizzleSuiviRepository().resumeEntonnoir(
          tenantId,
          `${periode.debut}T00:00:00.000Z`,
          `${dernierInclus}T23:59:59.999Z`,
        ),
    ),
    memoiserStatistiques(
      `pages:${tenantId}:${periode.debut}:${periode.fin}`,
      60_000,
      () =>
        new DrizzleSuiviRepository().resumePages(
          tenantId,
          `${periode.debut}T00:00:00.000Z`,
          `${dernierInclus}T23:59:59.999Z`,
        ),
    ),
    memoiserStatistiques(
      `campagnes:${tenantId}:${periode.debut}:${periode.fin}`,
      60_000,
      () =>
        new DrizzleSuiviRepository().resumeCampagnes(
          tenantId,
          `${periode.debut}T00:00:00.000Z`,
          `${dernierInclus}T23:59:59.999Z`,
        ),
    ),
    new DrizzleTicketRepository().lister(tenantId),
    new DrizzleFilsVoyageurRepository().listerParTenant(tenantId, {
      statut: "ouvert",
    }),
    new DrizzleFilsVoyageurRepository().listerMessagesPeriode(
      tenantId,
      new Date(`${periode.debut}T00:00:00.000Z`),
      new Date(`${periode.fin}T00:00:00.000Z`),
    ),
    new DrizzleDemandeSejourRepository().listerParTenant(tenantId),
    new DrizzleMenagesRepository().listerParPeriodeAvecTaches(
      tenantId,
      periode.debut,
      dernierInclus,
    ),
    new DrizzleDepenseRepository().lister(tenantId, {
      du: periode.debut,
      au: dernierInclus,
      limite: 1000,
    }),
    new DrizzleFactureRepository().listerParMois(
      tenantId,
      periode.debut,
      dernierInclus,
      zoneId,
    ),
    new DrizzlePaiementRepository().listerParMois(
      tenantId,
      periode.debut,
      dernierInclus,
      zoneId,
    ),
    new DrizzleCautionRepository().listerParTenant(tenantId),
    new DrizzleAvisRepository().listerParTenant(tenantId),
    new DrizzleFichesPoliceRepository().lister(tenantId, 500),
    new DrizzleSinistresRepository().listerParPeriode(
      tenantId,
      periode.debut,
      dernierInclus,
    ),
    new DrizzleEtatsDesLieuxRepository().listerParTenant(tenantId),
    new DrizzleConsommablesRepository().listerParTenant(tenantId),
    new DrizzleEntretiensRepository().listerParPeriode(
      tenantId,
      periode.debut,
      dernierInclus,
    ),
    new DrizzleObjetsTrouvesRepository().listerParPeriode(
      tenantId,
      periode.debut,
      dernierInclus,
    ),
    new DrizzleEcheancesPaiementRepository().listerAPayer(
      tenantId,
      aujourdHui,
      dans90Jours,
      zoneId,
    ),
    new DrizzleRelanceFactureRepository().listerPeriode(
      tenantId,
      periode.debut,
      dernierInclus,
    ),
    new DrizzlePaiementsProprietairesRepository().listerParTenant(tenantId),
    new DrizzleRecommandationsPrixRepository().listerParPlage(tenantId, {
      debut: periode.debut,
      fin: dernierInclus,
    }),
    new DrizzleReservationRepository().listerCreeesPeriode(
      tenantId,
      periode.debut,
      periode.fin,
      zoneId,
    ),
    new DrizzleEnvoisRelevesRepository().listerPeriode(
      tenantId,
      periode.debut,
      periode.fin,
    ),
    new DrizzleImportsBanqueRepository().listerRecents(tenantId, 1),
    new DrizzleAnnoncesConformiteRepository().listerParTenant(tenantId),
    new DrizzleRegistresRgpdRepository().trouver(tenantId),
    new DrizzleQuestionnairesRepository().listerParTenant(
      tenantId,
      new Date(`${periode.debut}T00:00:00.000Z`),
      new Date(`${periode.fin}T00:00:00.000Z`),
    ),
    new DrizzleAuditRepository().compterParFamille(
      tenantId,
      new Date(`${periode.debut}T00:00:00.000Z`),
      new Date(`${periode.fin}T00:00:00.000Z`),
    ),
    new DrizzleReservationRepository().listerParMois(
      tenantId,
      aujourdHui,
      ajouterJours(aujourdHui, 30),
      zoneId,
    ),
    new DrizzleAccesSerrureRepository().listerParTenant(tenantId),
    new DrizzleMissionRepository().listerParMois(
      tenantId,
      periode.debut,
      dernierInclus,
    ),
  ]);

  // Rapports d'un compte restreint : uniquement ses logements. Le filtre
  // porte sur les identifiants déjà chargés, jamais sur un paramètre d'URL.

  const perimetre = await perimetreDeSession(session, tenantId);
  const logements = filtrerParPerimetre(perimetre, logementsBruts);
  const logementsActifs = logements.filter(
    (logement) => logement.statut === "actif",
  );
  const idsLogements = new Set(
    logementsActifs.map((logement) => logement.id),
  );
  // Spec 011 (T030) : filtres de périmètre et pickup dans
  // `domain/rapports-calculs.ts`. Le pickup 7 j / 7 j précédents est la même
  // fenêtre glissante que l'historique (createdAt jour Paris).
  const reservationsSerie = filtrerPerimetreRapports(
    reservationsSerieBrutes,
    idsLogements,
  );
  const reservationsPickup = filtrerReservationsPickup(
    reservationsPickupBrutes as never,
    idsLogements,
    aujourdHui,
  );
  const { pickup7, pickup7Precedent, pickup7CaCentimes } = resumerPickup7(
    reservationsPickup as never,
    aujourdHui,
    jourParis,
  );
  const blocagesBrutsFiltres = filtrerPerimetreRapports(
    blocagesBruts,
    idsLogements,
  );
  const blocages = blocagesBrutsFiltres.map((blocage) =>
    versBlocageStat(blocage),
  );
  const nuitsParcPeriode =
    logementsActifs.length * nuitsEntre(periode.debut, periode.fin);
  const blocageResume = resumeBlocages(
    blocagesBrutsFiltres,
    periode.debut,
    periode.fin,
    nuitsParcPeriode,
  );
  const tickets = filtrerAucunOuDans(ticketsBruts, idsLogements);
  const fils = filtrerAucunOuDans(filsBruts, idsLogements);
  const resumesFils = await new DrizzleFilsVoyageurRepository().resumerMessagesParFils(
    tenantId,
    fils.map((fil) => fil.id),
  );
  const menages = filtrerPerimetreRapports(menagesBruts, idsLogements);
  const arriveeParReservation = new Map(
    reservationsSerie
      .filter((reservation): reservation is typeof reservation & { id: string } =>
        Boolean(reservation.id),
      )
      .map((reservation) => [reservation.id, reservation.debut]),
  );
  const accesSerrure = filtrerPerimetreRapports(
    accesSerrureBrutes,
    idsLogements,
  );
  const missions = filtrerPerimetreRapports(missionsBrutes, idsLogements);
  const depenses = depensesBrutes.filter(
    (depense) =>
      depense.logementId !== null && idsLogements.has(depense.logementId),
  );
  const factures = filtrerPerimetreRapports(facturesBrutes, idsLogements);
  const factureIds = new Set(factures.map((facture) => facture.id));
  const reservationsPeriodeIds = new Set(
    reservationsSerie.map((reservation) => reservation.id),
  );
  const paiements = paiementsBruts.filter(
    (paiement) =>
      (paiement.factureId !== null && factureIds.has(paiement.factureId)) ||
      (paiement.reservationId !== null &&
        reservationsPeriodeIds.has(paiement.reservationId)),
  );
  const cautions = cautionsBrutes.filter((caution) =>
    reservationsPeriodeIds.has(caution.reservationId),
  );

  // Une échéance ne porte pas le logement : il se lit par sa réservation,
  // elle-même déjà bornée au périmètre. Les réservations concernées peuvent
  // être antérieures à la fenêtre de série, d'où la lecture par identifiants.
  const echeanceReservationIds = [
    ...new Set([
      ...impayesBruts.map((echeance) => echeance.reservationId),
      ...echeancesFuturesBrutes.map((echeance) => echeance.reservationId),
    ]),
  ];
  const reservationsToutes = await new DrizzleReservationRepository().listerParIds(
    tenantId,
    echeanceReservationIds,
  );
  const logementParReservation = new Map(
    reservationsToutes.map((reservation) => [
      reservation.id,
      reservation.logementId,
    ]),
  );
  const impayes = impayesBruts.filter((echeance) => {
    const logementId = logementParReservation.get(echeance.reservationId);
    return logementId !== undefined && idsLogements.has(logementId);
  });
  const echeancesFutures = echeancesFuturesBrutes.filter((echeance) => {
    const logementId = logementParReservation.get(echeance.reservationId);
    return logementId !== undefined && idsLogements.has(logementId);
  });

  const mandats = filtrerParPerimetre(
    perimetre,
    mandatsBruts.map((mandat) => ({ ...mandat, id: mandat.logementId })),
  ).filter((mandat) => idsLogements.has(mandat.logementId));

  const reservationsStats = reservationsSerie.map((reservation) =>
    versReservationStat(reservation as never, jourParis),
  );
  const reservationsPeriode = reservationsSerie.filter(
    (reservation) =>
      reservation.debut < periode.fin && reservation.fin > periode.debut,
  );

  // --- Coûts et extras de la période ---
  const idsReservationsPeriode = reservationsPeriode
    .map((reservation) => reservation.id)
    .filter((id): id is string => typeof id === "string");
  const upsells = rapportsRepo.listerUpsellsParReservation
    ? await rapportsRepo.listerUpsellsParReservation(
        tenantId,
        idsReservationsPeriode,
      )
    : [];
  const sinistres = filtrerPerimetreRapports(sinistresBruts, idsLogements);
  const entretiens = filtrerPerimetreRapports(entretiensBruts, idsLogements);
  const coutsExtras = calculerCoutsExtras(
    upsells as never,
    reservationsSerie as never,
    menages as never,
    depenses as never,
    entretiens as never,
    sinistres as never,
    periode,
  );
  const {
    extrasParLogement,
    extrasTotalCentimes,
    tauxAttacheExtras,
    panierExtrasCentimes,
    menagesParLogement,
    depensesParLogement,
    entretiensParLogement,
    sinistresParLogement,
  } = coutsExtras;
  const nombreMoisPeriode = nombreMoisPourPeriode(type, periode);

  const kpi = calculerIndicateursKpi(
    periode,
    periodeReference,
    logementsActifs.length,
    reservationsStats as never,
    blocages as never,
    reservationsSerie as never,
    extrasTotalCentimes,
    aujourdHui,
  );
  const {
    indicateurs,
    indicateursPrecedents,
    indicateursADate,
    panierVoyageurCentimes,
    trevparCentimes,
  } = kpi;

  // --- Alertes, encaissement, trésorerie (domain/rapports-calculs.ts) ---
  const impayesAlertes = construireImpayesAlertes(
    impayes as never,
    reservationsToutes as never,
    dernierInclus,
  );
  const encaissement = calculerEncaissement(
    factures as never,
    paiements as never,
    impayesAlertes as never,
    periode,
  );
  const {
    factureTotalCentimes,
    encaisseCentimes,
    tauxRecouvrement,
    balanceAgee,
    dsoJours,
  } = encaissement;
  const tresorerie = calculerTresorerie(
    echeancesFutures as never,
    aujourdHui,
    relancesBrutes as never,
    paiements as never,
    payoutsBruts as never,
    envoisBruts as never,
    importsBruts as never,
  );
  const {
    tranchesTresorerie,
    tresorerieTotale,
    facturesRelanceesSize,
    facturesPayeesApresRelance,
    tauxRecuperationRelances,
    payoutsPayesCount,
    delaiMoyenPaiementProprietaire,
    payoutsEnAttenteCount,
    envoisReussis,
    envoisConsultes,
    tauxConsultationReleves,
    dernierImport,
    lignesRapprochees,
    lignesOrphelines,
    tauxRapprochement,
  } = tresorerie;

  // --- Détail par logement (P&L) ---
  const mandatParLogement = new Map(
    mandats.map((mandat) => [
      mandat.logementId,
      {
        commissionBp: mandat.commissionBp,
        chargesMensuellesCentimes: mandat.chargesMensuellesCentimes,
      },
    ]),
  );
  const lignesReleve = calculerLignesReleve(
    logementsActifs as never,
    mandatParLogement as never,
    reservationsStats as never,
    blocages as never,
    extrasParLogement as never,
    menagesParLogement as never,
    depensesParLogement as never,
    entretiensParLogement as never,
    sinistresParLogement as never,
    nombreMoisPeriode,
    periode,
  );
  const { totalCaCentimes, gapNuitsTotal, gapPotentielTotal, classement } =
    calculerTotauxEtClassement(lignesReleve as never);
  const nomZone = new Map(zones.map((zone) => [zone.id, zone.nom]));
  const parZone = calculerParZone(
    lignesReleve as never,
    logementsActifs as never,
    zones as never,
    totalCaCentimes,
    nomZone,
  );

  const alertes = [
    ...construireAlertesReleves({
      impayes: impayesAlertes as never,
      lignesReleve: lignesReleve as never,
    }),
    ...construireAlertesKpi({
      tauxOccupation: indicateurs.tauxOccupation,
      dsoJours,
      tauxAnnulation: indicateurs.tauxAnnulation,
    }),
  ].sort((a, b) =>
    a.severite === b.severite ? 0 : a.severite === "danger" ? -1 : 1,
  );

  // --- Mix canal (CA proratisé à la période affichée) ---
  const mixCanal = calculerMixCanal(
    reservationsPeriode
      .filter((reservation) =>
        statutCompteDansStatistiques(reservation.statut),
      )
      .map((reservation) => ({
        canal: canalDepuisSource(reservation.source),
        montantCentimes: montantProratise(
          reservation.montantCentimes,
          reservation.debut,
          reservation.fin,
          periode.debut,
          periode.fin,
        ),
        commissionCentimes: montantProratise(
          reservation.commissionCanalCentimes ?? 0,
          reservation.debut,
          reservation.fin,
          periode.debut,
          periode.fin,
        ),
        fraisCentimes: montantProratise(
          reservation.fraisCanalCentimes ?? 0,
          reservation.debut,
          reservation.fin,
          periode.debut,
          periode.fin,
        ),
      })),
  );

  // --- Série de 12 mois, pour voir la tendance ---
  const serie = serieIndicateurs({
    debut: debutSerie,
    fin: periode.fin,
    granularite: "mois",
    logementsActifs: logementsActifs.length,
    reservations: reservationsStats,
    blocages,
  });

  // --- Calendrier d'occupation du dernier mois de la période ---
  const { moisCalendrier, semainesCalendrier, occupationSemaine } =
    calculerCalendrierOccupation(
      dernierInclus,
      periode,
      logementsActifs.length,
      reservationsStats as never,
      blocages as never,
    );

  // --- Demande et conversion first-party ---
  const blocDemande = calculerBlocDemande(
    reservationsStats as never,
    reservationsPeriode as never,
    reservationsSerie as never,
    indicateurs.caCentimes,
    paniersBruts as never,
    recosBrutes as never,
    demandesBrutes as never,
    entonnoirSuivi as never,
    idsLogements,
    periode,
  );
  const {
    repartitionDuree,
    repartitionLeadTime,
    parCanal,
    clientsTotal,
    clientsRecurrents,
    fidelisation,
    paniersOuverts,
    paniersPayesCount,
    tauxRecuperationPaniers,
    paniersOuvertsCentimes,
    repartitionGroupe,
    recosPeriodeCount,
    recosAppliquees,
    tauxAcceptationRecos,
    visiteurs,
    sessions,
    conversions,
    tauxConversion,
    demandesPeriodeCount,
    demandesConverties,
    demandesRefusees,
    tauxConversionDemandes,
    motifsRefus,
    delaisSejours,
    promotions,
  } = blocDemande;

  // --- Exploitation ---
  const scoresIntervenants = perimetre.toutLeTenant
    ? await new CalculerScoresIntervenants(
        new DrizzleScoreIntervenantRepository(),
      ).executer({
        tenantId,
        du: periode.debut,
        au: dernierInclus,
      })
    : [];
  const prestataires = perimetre.toutLeTenant
    ? await new DrizzleUserRepository().listerParRole(tenantId, "presta")
    : [];
  const nomPrestataire = new Map(
    prestataires.map((prestataire) => [prestataire.id, prestataire.name]),
  );
  const logementNom = new Map(
    logementsActifs.map((logement) => [logement.id, logement.nom]),
  );

  // Fiscalité : tarif × nuits × voyageurs, sur les séjours comptés dont
  // l'arrivée tombe dans la période. Une taxe sans tarif reste non
  // calculable, jamais zéro par convention.
  const fiscal = await new ObtenirParametresFiscaux(
    new DrizzleParametresFiscauxRepository(),
  ).executer(tenantId);
  const taxeSejourAttendue = calculerTaxeSejourAttendue(
    reservationsSerie as never,
    idsLogements,
    periode,
    fiscal as never,
  );

  const blocExploitation = calculerBlocExploitation({
    tickets: tickets as never,
    fils: fils as never,
    resumesFils: resumesFils as never,
    messagesBruts: messagesBruts as never,
    menages: menages as never,
    arriveeParReservation,
    accesSerrure: accesSerrure as never,
    missions: missions as never,
    cautions: cautions as never,
    avisBruts: avisBruts as never,
    fichesBrutes: fichesBrutes as never,
    reservationsSerie: reservationsSerie as never,
    sinistres: sinistres as never,
    etatsBruts: etatsBruts as never,
    consommablesBruts: consommablesBruts as never,
    entretiens: entretiens as never,
    objetsBruts: objetsBruts as never,
    factures: factures as never,
    logementsActifs: logementsActifs as never,
    logementNom,
    idsLogements,
    periode,
    dernierInclus,
    jourParisFn: jourParis,
    maintenantIso: new Date().toISOString(),
  });
  const {
    ticketsOuverts,
    incidentsUrgents,
    ticketsPeriodeCount,
    mttrJours,
    messagesNonLus,
    filsSansLecture,
    messagesEntrants,
    messagesSortants,
    tauxReponseMessages,
    delaiMoyenReponseMinutes,
    departsNonConfirmes,
    menageCoutTotal,
    menageScores,
    menageDurees,
    cautionsMontantTotal,
    cautionsRetenues,
    cautionsCapturees,
    avisPeriodeCount,
    avisNotes,
    avisDistribution,
    avisRepondus,
    avisDelais,
    avisParLogementSource,
    fichesPeriodeCount,
    fichesVerifiees,
    nationalites,
    sejoursSansFiche,
    tauxCouvertureFiches,
    sinistresCoutEstime,
    sinistresIndemnises,
    etatsTotal,
    etatsManquants,
    etatsDegrades,
    coutRemplacementCentimes,
    consommablesCount,
    stocksRuptures,
    stocksBas,
    entretienCout,
    objetsCount,
    objetsTraites,
    objetsFrais,
    taxeSejourCollectee,
    menagesDetail,
    incidentsListe,
    menagesArriveesResume: menagesArrivees,
    accesSerrureResume,
    missionsResume,
  } = blocExploitation;

  const presentation = await construirePresentationRapports({
    langue,
    type,
    ancre,
    periode,
    periodeReference,
    dernierInclus,
    demande,
    modeComparaison,
    onglet,
    suffixeZone,
    premierCourant,
    dernierCourant,
    url: event.url,
    tenantId,
    avisBruts: avisBruts as never,
    idsLogements,
  });
  const {
    t,
    libellePeriode,
    liensPeriode,
    precedent,
    suivant,
    courant,
    suffixeExport,
    lienComparaison,
    lienOnglet,
    lienPartage,
    joursSemaine,
    formateurs,
    texteVariation,
    traduireMois,
    avisTendance,
  } = presentation;
  const { pourcent, pourcentPrecis, euros, nombre } = formateurs;
  void presentation;

  // --- Qualité : annonces, registre RGPD/audit, questionnaires ---
  const blocQualite = calculerBlocQualite(
    logementsActifs as never,
    annoncesConformiteBrutes as never,
    questionnairesBruts as never,
    registreRgpd as never,
    auditFamilles as never,
    dernierInclus,
    idsLogements,
  );
  const {
    qualiteAnnonces,
    questionnairesCount,
    questionnaireSerie,
    questionnaireMoyenne,
    questionnaireCriteres,
    rgpdResume,
    auditTotal,
    auditRgpd,
    auditTop,
  } = blocQualite;
  const questionnaires = questionnairesBruts.filter((questionnaire) =>
    idsLogements.has(questionnaire.logementId),
  );
  void questionnairesCount;
  void questionnaires;


  const sectionPerformance = buildSectionPerformance({
    t,
    indicateurs,
    indicateursPrecedents,
    indicateursADate,
    trevparCentimes,
    serie,
    mixCanal,
    extrasTotalCentimes,
    tauxAttacheExtras,
    panierExtrasCentimes,
    blocageResume,
    alertes,
    classement,
    parZone,
    nomZone,
    factureTotalCentimes,
    encaisseCentimes,
    tauxRecouvrement,
    dsoJours,
    balanceAgee,
    tranchesTresorerie,
    tresorerieTotale,
    facturesRelanceesSize,
    facturesPayeesApresRelance,
    tauxRecuperationRelances,
    payoutsPayesCount,
    delaiMoyenPaiementProprietaire,
    payoutsEnAttenteCount,
    envoisReussis,
    envoisConsultes,
    tauxConsultationReleves,
    dernierImport,
    lignesRapprochees,
    lignesOrphelines,
    tauxRapprochement,
    moisCalendrier,
    semainesCalendrier,
    joursSemaine,
    occupationSemaine,
    recosPeriodeCount,
    recosAppliquees,
    tauxAcceptationRecos,
    gapNuitsTotal,
    gapPotentielTotal,
    relancesBrutesCount: relancesBrutes.length,
    envoisBrutsCount: envoisBruts.length,
    formaterEuros,
    tf,
    langue,
    event,
    langueRequete,
    format: { ...formateurs, texteVariation, traduireMois },
    traduireMois,
  });
  const sectionDemande = buildSectionDemande({
    t,
    blocDemande,
    indicateurs,
    panierVoyageurCentimes,
    suiviResume,
    entonnoirSuivi,
    pagesSuivi,
    campagnesSuivi,
    pickup7,
    pickup7Precedent,
    pickup7CaCentimes,
    formaterEuros,
    format: formateurs,
  });
  const sectionExploitation = buildSectionExploitation({
    t,
    bloc: blocExploitation,
    indicateurs,
    scoresIntervenants,
    nomPrestataire,
    logementNom,
    formaterEuros,
    formaterAvecOptions,
    LIBELLES_SOURCE_AVIS,
    CRITERES_QUESTIONNAIRE,
    LIBELLES_CRITERE,
    langue,
    format: formateurs,
    qualite: { qualiteAnnonces, questionnaireSerie: questionnaireSerie, questionnaireMoyenne, questionnaireCriteres, rgpdResume, auditTotal, auditRgpd, auditTop, avisTendance, taxeSejourAttendue },
  });

  return { t, tz,
    langue,
    onglet,
    liensOnglet: {
      performance: lienOnglet("performance"),
      revenus: lienOnglet("revenus"),
      demande: lienOnglet("demande"),
      exploitation: lienOnglet("exploitation"),
    },
    lienPartage,
    periodeType: type,
    periodeLibelle: libellePeriode,
    ancre,
    debut: periode.debut,
    fin: dernierInclus,
    zones,
    zone: zoneId ?? "",
    suffixeExport,
    liensPeriode,
    comparer: modeComparaison,
    liensComparaison: {
      precedente: lienComparaison("precedente"),
      nMoins1: lienComparaison("n-1"),
    },
    precedent,
    suivant,
    courant,
    ...sectionPerformance,
    demande: sectionDemande.demande,
    exploitation: sectionExploitation.exploitation,
  };
};


export const actions: Actions = {
  partager: async (event) => {
    const langue = langueRequete(event);
    const t = traductionsRapports(langue);
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const debut = String(donnees.get("debut") ?? "").trim();
    const fin = String(donnees.get("fin") ?? "").trim();
    const zoneDemandee = String(donnees.get("zone") ?? "").trim();
    if (!dateIsoValide(debut) || !dateIsoValide(fin) || debut > fin) {
      return fail(400, { erreur: t.errPeriodePartage });
    }
    const zoneId = zoneDemandee
      ? (
          await resoudreFiltreZone(
            new URL(
              `https://lcd.local/?zone=${encodeURIComponent(zoneDemandee)}`,
            ),
            tenantId,
          )
        ).zoneId ?? null
      : null;

    const token = randomBytes(24).toString("base64url");
    await new DrizzlePartagesRapportsRepository().creer({
      tenantId,
      token,
      debut,
      fin,
      zoneId,
      expireLe: new Date(Date.now() + 30 * 86_400_000),
      creePar: session.user.email,
    });
    await withTenant(tenantId, (tx) =>
      tx.insert(auditLogs).values({
        tenantId,
        qui: session.user.email,
        action: "rapport.partage",
        cible: `${debut}:${fin}`,
        ref: token,
        payload: { debut, fin, zoneId },
      }),
    );

    // L'action est postée sur `?/partager` : la query de l'écran d'origine
    // n'est pas conservée. On la reconstruit depuis les champs cachés du
    // formulaire pour revenir sur le même onglet, la même période et le même
    // filtre de zone après la création du lien.
    const params = construireParametresRetourPartage(donnees, zoneId, token);
    redirect(303, `/hote/rapports?${params.toString()}`);
  },
};

