import { describe, expect, it, vi } from "vitest";
import { moisCourant } from "@/domain/calendrier";
import {
  MOIS_SERIE,
  ONGLETS_RAPPORTS,
  buildSectionDemande,
  buildSectionExploitation,
  buildSectionExploitationQualite,
  buildSectionPerformance,
  construireFormateurs,
  construireLiensPeriode,
  debutSeriePour,
  demandeDepuisParametres,
  joursSemaineLibelles,
  libellePeriode,
  lienComparaison,
  lienOnglet,
  lienPeriode,
  ongletValide,
  texteVariation,
  type ContexteLiens,
} from "@/domain/rapports-presentation";

const format = {
  pourcent: (valeur: number | null) =>
    valeur === null ? "—" : `${Math.round(valeur * 100)} %`,
  pourcentPrecis: (valeur: number | null) =>
    valeur === null ? "—" : `${Math.round(valeur * 1000) / 10} %`,
  euros: (centimes: number | null) =>
    centimes === null ? "—" : `€${centimes}`,
  nombre: (valeur: number) => String(valeur),
  texteVariation: (valeur: number | null, precedent: number | null) =>
    `var:${valeur}/${precedent}`,
  traduireMois: (cle: string) => `mois:${cle}`,
};

const euro = (centimes: number) => `€${centimes}`;
const tf = (gabarit: string, params: Record<string, number>, lng: string) =>
  `${gabarit}:${JSON.stringify(params)}:${lng}`;
const t = new Proxy({} as Record<string, string>, {
  get: (_cible, cle) => String(cle),
});
const langue = "fr";

function contexteLiens(overrides: Partial<ContexteLiens> = {}): ContexteLiens {
  return {
    demande: { type: "mois", ancre: "2026-03" },
    type: "mois",
    modeComparaison: "precedente",
    onglet: "performance",
    suffixeZone: "",
    premierCourant: "2026-12-01",
    dernierCourant: "2026-12-31",
    urlActuelle: new URL("https://lcd.test/hote/rapports?mois=2026-03"),
    ...overrides,
  };
}

function perfContext(): ContextePerf {
  const occupationSemaine = Array.from({ length: 8 }, (_, index) => ({
    tauxOccupation: index === 0 ? null : index / 10,
  }));
  return {
    t,
    format,
    formaterEuros: euro,
    tf,
    langue,
    indicateurs: {
      caCentimes: 100_000,
      tauxOccupation: 0.5,
      nuitsVendues: 15,
      nuitsDisponibles: 30,
      adrCentimes: 8_000,
      revparCentimes: 4_000,
      sejours: 3,
      annulations: 1,
      dureeMoyenneNuits: 4.2,
      leadTimeMoyenJours: 12.5,
    },
    indicateursPrecedents: {
      caCentimes: 80_000,
      tauxOccupation: 0.4,
      nuitsVendues: 12,
      nuitsDisponibles: 30,
      adrCentimes: 7_500,
      revparCentimes: 3_000,
      sejours: 2,
      annulations: 0,
      dureeMoyenneNuits: 3.5,
      leadTimeMoyenJours: 10,
    },
    indicateursADate: {
      caCentimes: 50_000,
      tauxOccupation: 0.6,
      nuitsVendues: 9,
      nuitsDisponibles: 15,
      adrCentimes: 8_500,
      revparCentimes: 4_500,
      sejours: 2,
      annulations: 0,
      dureeMoyenneNuits: 4,
      leadTimeMoyenJours: 11,
    } as Record<string, number | null> | null,
    trevparCentimes: 3_500,
    serie: [
      {
        cle: "2026-04",
        indicateurs: {
          caCentimes: 40_000,
          tauxOccupation: 0.4,
          nuitsVendues: 12,
        },
      },
      {
        cle: "2026-05",
        indicateurs: {
          caCentimes: 60_000,
          tauxOccupation: 0.6,
          nuitsVendues: 18,
        },
      },
    ],
    mixCanal: [
      {
        canal: "direct",
        reservations: 2,
        caCentimes: 70_000,
        commissionCentimes: 0,
        fraisCentimes: 500,
        netCentimes: 69_500,
        partCa: 0.7,
      },
      {
        canal: "airbnb",
        reservations: 1,
        caCentimes: 30_000,
        commissionCentimes: 4_500,
        fraisCentimes: 0,
        netCentimes: 25_500,
        partCa: 0.3,
      },
    ],
    extrasTotalCentimes: 5_000,
    tauxAttacheExtras: 0.5,
    panierExtrasCentimes: 2_500 as number | null,
    blocageResume: {
      nuitsBloquees: 4,
      tauxBlocage: 0.1,
      motifs: [{ motif: "travaux", nuits: 4, nombre: 1 }],
    },
    alertes: [{ id: "a1", severite: "warn", message: "Alerte" }],
    classement: [
      {
        logementId: "l1",
        rang: 1,
        logementNom: "L1",
        sejours: 2,
        nuits: 10,
        occupation: 0.5,
        adrCentimes: 8_000,
        revparCentimes: 4_000,
        caCentimes: 80_000,
        extrasCentimes: 3_000,
        caTotalCentimes: 83_000,
        partCa: 0.6,
        commissionCentimes: 8_000,
        commissionCanalCentimes: 2_000,
        fraisCanalCentimes: 500,
        chargesCentimes: 10_000,
        coutMenageCentimes: 2_000,
        depensesCentimes: 1_000,
        coutEntretienCentimes: 500,
        coutSinistresCentimes: 0,
        coutParNuitCentimes: 600,
        netCentimes: 60_000,
        seuilRentabilite: { tauxOccupation: 0.65, nuitsNecessaires: 12 },
      },
      {
        logementId: "l2",
        rang: 2,
        logementNom: "L2",
        sejours: 1,
        nuits: 4,
        occupation: null,
        adrCentimes: null,
        revparCentimes: null,
        caCentimes: 0,
        extrasCentimes: 0,
        caTotalCentimes: 0,
        partCa: null,
        commissionCentimes: 0,
        commissionCanalCentimes: 0,
        fraisCanalCentimes: 0,
        chargesCentimes: 0,
        coutMenageCentimes: 0,
        depensesCentimes: 500,
        coutEntretienCentimes: 0,
        coutSinistresCentimes: 0,
        coutParNuitCentimes: null,
        netCentimes: -500,
        seuilRentabilite: null,
      },
    ],
    parZone: [
      {
        zoneId: "z1",
        nom: "ignoré",
        logements: 2,
        sejours: 3,
        nuits: 14,
        nuitsDisponibles: 30,
        caCentimes: 80_000,
        extrasCentimes: 3_000,
        caTotalCentimes: 83_000,
        coutMenageCentimes: 2_000,
        depensesCentimes: 1_500,
        netCentimes: 59_500,
        occupation: 0.5,
        partCa: 0.8,
      },
      {
        zoneId: "z2",
        nom: "ignoré",
        logements: 1,
        sejours: 1,
        nuits: 4,
        nuitsDisponibles: 30,
        caCentimes: 0,
        extrasCentimes: 0,
        caTotalCentimes: 0,
        coutMenageCentimes: 0,
        depensesCentimes: 0,
        netCentimes: -500,
        occupation: null,
        partCa: 0,
      },
      {
        zoneId: "",
        nom: "ignoré",
        logements: 0,
        sejours: 0,
        nuits: 0,
        nuitsDisponibles: 0,
        caCentimes: 0,
        extrasCentimes: 0,
        caTotalCentimes: 0,
        coutMenageCentimes: 0,
        depensesCentimes: 0,
        netCentimes: 0,
        occupation: null,
        partCa: null,
      },
    ],
    nomZone: new Map([["z1", "Zone Une"]]),
    factureTotalCentimes: 200_000,
    encaisseCentimes: 150_000,
    tauxRecouvrement: 0.75,
    dsoJours: 12.5 as number | null,
    balanceAgee: [{ libelle: "0–30", montantCentimes: 10_000, nombre: 1 }],
    tranchesTresorerie: [
      { libelle: "0–30", montantCentimes: 50_000, nombre: 2 },
    ],
    tresorerieTotale: 50_000,
    facturesRelanceesSize: 2,
    facturesPayeesApresRelance: 1,
    tauxRecuperationRelances: 0.5,
    payoutsPayesCount: 3,
    delaiMoyenPaiementProprietaire: 4.5 as number | null,
    payoutsEnAttenteCount: 1,
    envoisReussis: 4,
    envoisConsultes: 3,
    tauxConsultationReleves: 0.75,
    dernierImport: {
      lignesRapprochees: 10,
      lignesOrphelines: 2,
      ecartBp: 12,
    } as { lignesRapprochees: number; lignesOrphelines: number; ecartBp: number } | null,
    lignesRapprochees: 10,
    lignesOrphelines: 2,
    tauxRapprochement: 0.83,
    moisCalendrier: "2026-05",
    semainesCalendrier: [[null, "2026-05-01"]],
    joursSemaine: ["lun", "mar", "mer", "jeu", "ven", "sam", "dim"],
    occupationSemaine,
    recosPeriodeCount: 4,
    recosAppliquees: 2,
    tauxAcceptationRecos: 0.5,
    gapNuitsTotal: 6,
    gapPotentielTotal: 48_000,
    relancesBrutesCount: 3,
    envoisBrutsCount: 5,
  } as unknown as ContextePerf;
}

function demandeContext() {
  return {
    t,
    format,
    formaterEuros: euro,
    blocDemande: {
      repartitionDuree: [{ libelle: "1–3", nombre: 2 }],
      repartitionLeadTime: [{ libelle: "0–7", nombre: 1 }],
      parCanal: [
        {
          canal: "direct",
          sejours: 2,
          annulations: 1,
          caCentimes: 50_000,
          tauxAnnulation: 1 / 3,
        },
      ],
      clientsTotal: 4,
      clientsRecurrents: 2,
      fidelisation: {
        ltvMoyenneCentimes: 45_000 as number | null,
        ltvRecurrentsCentimes: 60_000 as number | null,
        partCaRecurrents: 0.4 as number | null,
      },
      paniersOuverts: [{ id: "p1" }],
      paniersCreesCount: 3,
      paniersPayesCount: 2,
      tauxRecuperationPaniers: 0.67,
      paniersOuvertsCentimes: 12_000,
      repartitionGroupe: [{ libelle: "1", nombre: 2 }],
      recosPeriodeCount: 5,
      recosAppliquees: 3,
      tauxAcceptationRecos: 0.6,
      visiteurs: 100,
      sessions: 50,
      conversions: 5,
      tauxConversion: 0.1,
      demandesPeriodeCount: 6,
      demandesConverties: 2,
      demandesRefusees: 1,
      tauxConversionDemandes: 1 / 3,
      motifsRefus: [
        { motif: "", nombre: 1 },
        { motif: "dates", nombre: 2 },
      ],
      delaisSejours: {
        lastMinute: 2,
        partLastMinute: 0.3,
        sejoursCourts: 1,
        partSejoursCourts: 0.2,
      },
      promotions: [
        { code: "PROMO", reservations: 2, caCentimes: 20_000, partCa: 0.2 },
      ],
    },
    indicateurs: {
      annulations: 1,
      tauxAnnulation: 0.25 as number | null,
      panierMoyenCentimes: 25_000 as number | null,
      dureeMoyenneNuits: 4.2 as number | null,
      leadTimeMoyenJours: 12.5 as number | null,
    },
    panierVoyageurCentimes: 15_000 as number | null,
    suiviResume: { revenuCentimes: 90_000 },
    entonnoirSuivi: { parType: { page_vue: 120, soumission: 8 } as Record<string, number> },
    pagesSuivi: [{ chemin: "/", vues: 10 }],
    campagnesSuivi: [
      {
        source: null as string | null,
        campagne: null as string | null,
        sessions: 0,
        conversions: 0,
        revenuCentimes: 0,
      },
      {
        source: "google" as string | null,
        campagne: "marque" as string | null,
        sessions: 12,
        conversions: 2,
        revenuCentimes: 30_000,
      },
    ],
    pickup7: [{ id: "a" }, { id: "b" }],
    pickup7Precedent: [{ id: "c" }],
    pickup7CaCentimes: 40_000,
  };
}

function exploitationContext() {
  return {
    t,
    format,
    formaterEuros: euro,
    formaterAvecOptions: (
      date: Date,
      lng: string,
      options: Intl.DateTimeFormatOptions,
    ) => `F:${date.toISOString()}:${lng}:${options.month}`,
    langue,
    LIBELLES_SOURCE_AVIS: { direct: "Direct", airbnb: "Airbnb" },
    CRITERES_QUESTIONNAIRE: ["proprete", "accueil"],
    LIBELLES_CRITERE: { proprete: "Propreté", accueil: "Accueil" },
    indicateurs: { sejours: 3 },
    scoresIntervenants: [
      { userId: "u1", interventions: 4, score: 85, qualite: 90, ponctualite: 95 },
      { userId: "u2", interventions: 0, score: null, qualite: null, ponctualite: null },
    ],
    nomPrestataire: new Map([["u1", "Presta Un"]]),
    logementNom: new Map([["l1", "Logement Un"]]),
    bloc: {
      ticketsOuverts: [{ id: "t1" }],
      incidentsUrgents: [],
      ticketsPeriodeCount: 3,
      filsCount: 2,
      menagesCount: 4,
      sinistresCount: 1,
      entretiensCount: 2,
      mttrJours: 2.5 as number | null,
      messagesNonLus: 3,
      filsSansLecture: 1,
      messagesEntrants: 5,
      messagesSortants: 4,
      tauxReponseMessages: 0.8,
      delaiMoyenReponseMinutes: 90 as number | null,
      departsNonConfirmes: 1,
      menageCoutTotal: 12_000,
      menageScores: [4, 5],
      menageDurees: [30, 45],
      cautionsMontantTotal: 20_000,
      cautionsRetenues: 5_000,
      cautionsCapturees: 4_000,
      avisPeriodeCount: 2,
      avisNotes: [4, 5],
      avisDistribution: [
        { libelle: "4", nombre: 1 },
        { libelle: "5", nombre: 1 },
      ],
      avisRepondus: 1,
      avisDelais: [1.5, 2.5],
      avisParLogementSource: [
        { logementId: "l1", source: "direct", nombre: 1, moyenne: 4.5, tauxReponse: 1 },
        { logementId: "l2", source: "airbnb", nombre: 1, moyenne: null, tauxReponse: null },
      ],
      fichesPeriodeCount: 2,
      fichesVerifiees: 1,
      nationalites: [{ nationalite: "FR", nombre: 1, part: 0.5 }],
      sejoursSansFiche: 1,
      tauxCouvertureFiches: 0.5,
      sinistresCoutEstime: 10_000,
      sinistresIndemnises: 4_000,
      etatsTotal: 1,
      etatsManquants: 0,
      etatsDegrades: 1,
      coutRemplacementCentimes: 3_000,
      consommablesCount: 2,
      stocksRuptures: 0,
      stocksBas: 1,
      entretienCout: 5_000,
      objetsCount: 2,
      objetsTraites: 1,
      objetsFrais: 800,
      taxeSejourCollectee: 1_200,
      menagesDetail: [
        { id: "l1", nom: "Logement Un", menages: 2, coutCentimes: 8_000, scoreMoyen: 4.5, dureeMoyenne: 40 },
        { id: "l2", nom: "Logement Deux", menages: 1, coutCentimes: 4_000, scoreMoyen: null, dureeMoyenne: null },
      ],
      incidentsListe: [
        {
          id: "i1",
          ref: "INC-1",
          sujet: "Fuite",
          priorite: "urgente",
          logement: "Logement Un",
          creeLe: "2026-05-02",
        },
      ],
      menagesArriveesResume: {
        faits: 2,
        checklistsCompletes: 1,
        tauxChecklistComplete: 0.5,
        apres: 2,
        problemes: 1,
        tauxRetard: 0.2,
        lignes: [
          {
            position: "apres",
            date: "2026-05-02",
            menageId: "m1",
            ref: "M1",
            logementId: "l1",
            arrivee: "2026-05-03" as string | null,
            statut: "fait",
            tachesFaites: 2,
            tachesTotal: 2,
          },
          {
            position: "apres",
            date: "2026-05-04",
            menageId: "m2",
            ref: "M2",
            logementId: "l2",
            arrivee: null as string | null,
            statut: "en_retard",
            tachesFaites: 0,
            tachesTotal: 2,
          },
          {
            position: "avant",
            date: "2026-05-01",
            menageId: "m3",
            ref: "M3",
            logementId: "l1",
            arrivee: "2026-05-02" as string | null,
            statut: "fait",
            tachesFaites: 1,
            tachesTotal: 2,
          },
        ],
      },
      accesSerrureResume: {
        total: 3,
        actifs: 1,
        aVenir: 1,
        expires: 1,
        revoques: 0,
        aRenouveler: 1,
        tauxRevocation: 0.25,
        parLogement: [
          { logementId: "l1", total: 2, actifs: 1, expires: 1, revoques: 0 },
          { logementId: "l2", total: 1, actifs: 0, expires: 0, revoques: 1 },
        ],
      },
      missionsResume: {
        total: 5,
        terminees: 4,
        preuves: { refusees: 1, tauxRefus: 0.2 as number | null },
        dureeMoyenneMinutes: 35 as number | null,
        ecartMoyenMinutes: 15 as number | null,
      },
    },
    qualite: {
      qualiteAnnonces: {
        totalLogements: 2,
        publies: 1,
        complets: 1,
        scoreMoyen: 75 as number | null,
        mentions: [
          { code: "dpe", libelle: "DPE", manquantes: 0, total: 0 },
          { code: "photos", libelle: "Photos", manquantes: 2, total: 4 },
        ],
        lignes: [
          {
            id: "l1",
            nom: "Logement Un",
            publication: "publie",
            pourcentage: 90,
            dpeGes: true,
            enregistrement: true,
            manquantes: [] as { libelle: string }[],
          },
          {
            id: "l2",
            nom: "Logement Deux",
            publication: "brouillon",
            pourcentage: 50,
            dpeGes: false,
            enregistrement: false,
            manquantes: [{ libelle: "DPE" }, { libelle: "Photos" }],
          },
        ],
      },
      questionnairesCount: 2,
      questionnaireSerie: [
        { mois: "2026-04", reponses: 1, moyenne: 4.2 as number | null },
        { mois: "2026-05", reponses: 0, moyenne: null as number | null },
      ],
      questionnaireMoyenne: 4.25 as number | null,
      questionnaireCriteres: {
        proprete: 4.56 as number | null,
        accueil: null as number | null,
      } as Record<string, number | null>,
      rgpdResume: {
        actifs: 2,
        documentes: 1,
        pourcentage: 50,
        complet: false,
        manquants: [
          { finalite: "Prospection" },
          { finalite: "Archivage" },
        ] as { finalite: string }[],
      },
      auditTotal: 10,
      auditRgpd: 3,
      auditTop: [
        { famille: "rgpd", nombre: 3 },
        { famille: "donnees", nombre: 2 },
      ],
      avisTendance: [{ libelle: "avr.", note: 4.5 }],
      taxeSejourAttendue: 1_000 as number | null,
    },
  };
}

type ContextePerf = Parameters<typeof buildSectionPerformance>[0];
type ContexteDemande = Parameters<typeof buildSectionDemande>[0];
type ContexteExploitation = Parameters<typeof buildSectionExploitation>[0];

const perf = (overrides: Partial<ReturnType<typeof perfContext>> = {}) =>
  ({ ...perfContext(), ...overrides }) as unknown as ContextePerf;
const demande = (overrides: Partial<ReturnType<typeof demandeContext>> = {}) =>
  ({ ...demandeContext(), ...overrides }) as unknown as ContexteDemande;
const exploitation = (
  overrides: Partial<ReturnType<typeof exploitationContext>> = {},
) => ({ ...exploitationContext(), ...overrides }) as unknown as ContexteExploitation;

describe("rapports-presentation — onglets et liens", () => {
  it("valide les onglets et calcule le début de série", () => {
    expect(ONGLETS_RAPPORTS).toHaveLength(4);
    expect(MOIS_SERIE).toBe(12);
    expect(ongletValide("performance")).toBe(true);
    expect(ongletValide("demande")).toBe(true);
    expect(ongletValide("inconnu")).toBe(false);
    expect(debutSeriePour("2026-12")).toBe("2026-01-01");
  });

  it("construit les liens de période demandée", () => {
    const contexte = contexteLiens();
    expect(lienPeriode({ type: "mois", ancre: "2026-03" }, contexte)).toBe(
      "/hote/rapports?mois=2026-03",
    );
    expect(lienPeriode({ type: "mois" }, contexte)).toBe(
      `/hote/rapports?mois=${moisCourant()}`,
    );
    expect(
      lienPeriode(
        {
          type: "personnalisee",
          debut: "2026-01-05",
          fin: "2026-01-20",
        },
        contexte,
      ),
    ).toBe(
      "/hote/rapports?periode=personnalisee&debut=2026-01-05&fin=2026-01-20",
    );
    expect(lienPeriode({ type: "personnalisee" }, contexte)).toBe(
      "/hote/rapports?periode=personnalisee&debut=2026-12-01&fin=2026-12-31",
    );
    expect(lienPeriode({ type: "trimestre", ancre: "2026-04" }, contexte)).toBe(
      "/hote/rapports?periode=trimestre&ancre=2026-04",
    );
    expect(lienPeriode({ type: "trimestre" }, contexte)).toBe(
      "/hote/rapports?periode=trimestre",
    );
    expect(
      lienPeriode(
        { type: "annee", ancre: "2026" },
        contexteLiens({
          modeComparaison: "n-1",
          onglet: "demande",
          suffixeZone: "&zone=z1",
        }),
      ),
    ).toBe(
      "/hote/rapports?periode=annee&ancre=2026&comparer=n-1&onglet=demande&zone=z1",
    );
  });

  it("construit les familles de liens, précédent, suivant et courant", () => {
    const liens = construireLiensPeriode(
      contexteLiens({ suffixeZone: "&zone=z1" }),
      { debut: "2026-03-01", fin: "2026-04-01" },
      "2026-03-31",
    );
    expect(liens.liensPeriode.mois).toBe("/hote/rapports?mois=2026-03&zone=z1");
    expect(liens.liensPeriode.trimestre).toBe(
      "/hote/rapports?periode=trimestre&ancre=2026-03&zone=z1",
    );
    expect(liens.liensPeriode.annee).toBe(
      "/hote/rapports?periode=annee&ancre=2026&zone=z1",
    );
    expect(liens.liensPeriode.personnalisee).toBe(
      "/hote/rapports?periode=personnalisee&debut=2026-12-01&fin=2026-12-31&zone=z1",
    );
    expect(liens.precedent).toBe("/hote/rapports?mois=2026-02&zone=z1");
    expect(liens.suivant).toBe("/hote/rapports?mois=2026-04&zone=z1");
    expect(liens.courant).toBe(`/hote/rapports?mois=${moisCourant()}&zone=z1`);
    expect(liens.suffixeExport).toBe("debut=2026-03-01&fin=2026-03-31&zone=z1");
  });

  it("gère une période personnalisée (liens vides, bornes de la période)", () => {
    const contexte = contexteLiens({
      demande: { type: "personnalisee", debut: "2026-01-10", fin: "2026-02-10" },
      type: "personnalisee",
      onglet: "performance",
    });
    const liens = construireLiensPeriode(
      contexte,
      { debut: "2026-01-10", fin: "2026-02-11" },
      "2026-02-10",
    );
    expect(liens.liensPeriode.personnalisee).toBe(
      "/hote/rapports?periode=personnalisee&debut=2026-01-10&fin=2026-02-10",
    );
    expect(liens.precedent).toBe("");
    expect(liens.suivant).toBe("");
    expect(liens.courant).toBe("");
    expect(lienComparaison("n-1", new URL("https://lcd.test/hote/rapports?mois=2026-03"))).toBe(
      "/hote/rapports?mois=2026-03&comparer=n-1",
    );
    expect(lienOnglet("demande", new URL("https://lcd.test/hote/rapports?mois=2026-03"))).toBe(
      "/hote/rapports?mois=2026-03&onglet=demande",
    );
  });

  it("gère les liens courant trimestre et année", () => {
    const trimestre = construireLiensPeriode(
      contexteLiens({ demande: { type: "trimestre", ancre: "2026-05" }, type: "trimestre" }),
      { debut: "2026-04-01", fin: "2026-07-01" },
      "2026-06-30",
    );
    expect(trimestre.courant).toBe(
      `/hote/rapports?periode=trimestre&ancre=${moisCourant()}`,
    );
    expect(trimestre.precedent).toBe("/hote/rapports?periode=trimestre&ancre=2026-02");
    const annee = construireLiensPeriode(
      contexteLiens({ demande: { type: "annee", ancre: "2025" }, type: "annee" }),
      { debut: "2025-01-01", fin: "2026-01-01" },
      "2025-12-31",
    );
    expect(annee.courant).toBe(
      `/hote/rapports?periode=annee&ancre=${moisCourant().slice(0, 4)}`,
    );
    expect(annee.liensPeriode.annee).toBe("/hote/rapports?periode=annee&ancre=2025");
  });
});

describe("rapports-presentation — libellés et formatage", () => {
  it("formate le libellé de chaque type de période", () => {
    const libelles = { trimestre: "T", du: "du", au: "au" };
    expect(
      libellePeriode(
        "mois",
        "2026-03",
        { debut: "2026-03-01", fin: "2026-04-01" },
        "2026-03-31",
        (date) => `[${date}]`,
        (date) => `mois-long:${date.toISOString()}`,
        libelles,
      ),
    ).toBe("mois-long:2026-03-01T12:00:00.000Z");
    expect(
      libellePeriode(
        "trimestre",
        "2026-05",
        { debut: "2026-04-01", fin: "2026-07-01" },
        "2026-06-30",
        (date) => `[${date}]`,
        () => "jamais",
        libelles,
      ),
    ).toBe("T 2 2026");
    expect(
      libellePeriode(
        "annee",
        "2026",
        { debut: "2026-01-01", fin: "2027-01-01" },
        "2026-12-31",
        (date) => `[${date}]`,
        () => "jamais",
        libelles,
      ),
    ).toBe("2026");
    expect(
      libellePeriode(
        "personnalisee",
        "2026-01",
        { debut: "2026-01-02", fin: "2026-02-02" },
        "2026-01-31",
        (date) => `[${date}]`,
        () => "jamais",
        libelles,
      ),
    ).toBe("du [2026-01-02] au [2026-01-31]");
  });

  it("construit les formateurs et gère les valeurs nulles", () => {
    const formaterEuros = vi.fn((centimes: number, lng?: string) => `${centimes}:${lng}`);
    const formaterNombre = vi.fn(
      (valeur: number, lng: string, options: Intl.NumberFormatOptions) =>
        `${valeur}|${lng}|${options.style ?? "decimal"}`,
    );
    const f = construireFormateurs("fr", formaterEuros, formaterNombre);
    expect(f.pourcent(null)).toBe("—");
    expect(f.pourcent(0.126)).toBe("13 %");
    expect(f.pourcentPrecis(null)).toBe("—");
    expect(f.pourcentPrecis(0.126)).toBe("0.126|fr|percent");
    expect(f.euros(null)).toBe("—");
    expect(f.euros(1234)).toBe("1234:fr");
    expect(formaterEuros).toHaveBeenCalledWith(1234, "fr");
    expect(f.nombre(12.34)).toBe("12.34|fr|decimal");
  });

  it("formate la variation et les jours de la semaine", () => {
    const formaterNombre = vi.fn(
      (valeur: number, lng: string, options: Intl.NumberFormatOptions) =>
        `${valeur}${options.signDisplay ?? ""}${lng}`,
    );
    expect(texteVariation(1, 2, "vs n-1", () => null, formaterNombre, "fr")).toBe("—");
    expect(texteVariation(1, 0, "vs n-1", () => 0.123, formaterNombre, "fr")).toBe(
      "0.123alwaysfr vs n-1",
    );
    const jours = joursSemaineLibelles((date, options) => {
      expect(options).toEqual({ weekday: "short", timeZone: "UTC" });
      return String(date.getUTCDate());
    });
    expect(jours).toEqual(["5", "6", "7", "8", "9", "10", "11"]);
  });

  it("construit la demande depuis les paramètres d'URL", () => {
    const defaut = demandeDepuisParametres(
      new URL("https://lcd.test/hote/rapports"),
      "2026-05",
    );
    expect(defaut).toEqual({
      type: "mois",
      ancre: "2026-05",
      demande: { type: "mois", ancre: "2026-05" },
      premierCourant: "2026-05-01",
      dernierCourant: "2026-05-31",
    });
    const mois = demandeDepuisParametres(
      new URL("https://lcd.test/hote/rapports?mois=2027-02"),
      "2026-05",
    );
    expect(mois.ancre).toBe("2027-02");
    const moisInvalide = demandeDepuisParametres(
      new URL("https://lcd.test/hote/rapports?mois=abc"),
      "2026-05",
    );
    expect(moisInvalide.ancre).toBe("2026-05");
    const typeInconnu = demandeDepuisParametres(
      new URL("https://lcd.test/hote/rapports?periode=inconnue&mois=2026-07"),
      "2026-05",
    );
    expect(typeInconnu.type).toBe("mois");
    expect(typeInconnu.ancre).toBe("2026-07");
    const trimestre = demandeDepuisParametres(
      new URL("https://lcd.test/hote/rapports?periode=trimestre&ancre=2026-04"),
      "2026-05",
    );
    expect(trimestre).toMatchObject({ type: "trimestre", ancre: "2026-04" });
    const trimestreAncreInvalide = demandeDepuisParametres(
      new URL("https://lcd.test/hote/rapports?periode=trimestre&ancre=2026-13"),
      "2026-05",
    );
    expect(trimestreAncreInvalide.ancre).toBe("2026-05");
    const annee = demandeDepuisParametres(
      new URL("https://lcd.test/hote/rapports?periode=annee&ancre=2025"),
      "2026-05",
    );
    expect(annee).toMatchObject({ type: "annee", ancre: "2025" });
    const anneeInvalide = demandeDepuisParametres(
      new URL("https://lcd.test/hote/rapports?periode=annee&ancre=2026-04"),
      "2026-05",
    );
    expect(anneeInvalide.ancre).toBe("2026");
    const personnalisee = demandeDepuisParametres(
      new URL(
        "https://lcd.test/hote/rapports?periode=personnalisee&debut=2026-03-01&fin=2026-03-31",
      ),
      "2026-05",
    );
    expect(personnalisee.demande).toEqual({
      type: "personnalisee",
      debut: "2026-03-01",
      fin: "2026-03-31",
    });
    const ordreInvalide = demandeDepuisParametres(
      new URL(
        "https://lcd.test/hote/rapports?periode=personnalisee&debut=2026-03-31&fin=2026-03-01",
      ),
      "2026-05",
    );
    expect(ordreInvalide.demande).toEqual({
      type: "personnalisee",
      debut: "2026-05-01",
      fin: "2026-05-31",
    });
    const tropLongue = demandeDepuisParametres(
      new URL(
        "https://lcd.test/hote/rapports?periode=personnalisee&debut=2025-01-01&fin=2026-12-31",
      ),
      "2026-05",
    );
    expect(tropLongue.demande).toEqual({
      type: "personnalisee",
      debut: "2026-05-01",
      fin: "2026-05-31",
    });
    const datesInvalides = demandeDepuisParametres(
      new URL(
        "https://lcd.test/hote/rapports?periode=personnalisee&debut=nope&fin=2026-02-40",
      ),
      "2026-05",
    );
    expect(datesInvalides.demande).toEqual({
      type: "personnalisee",
      debut: "2026-05-01",
      fin: "2026-05-31",
    });
    const limite = demandeDepuisParametres(
      new URL(
        "https://lcd.test/hote/rapports?periode=personnalisee&debut=2026-01-01&fin=2027-01-01",
      ),
      "2026-05",
    );
    expect(limite.demande).toEqual({
      type: "personnalisee",
      debut: "2026-01-01",
      fin: "2027-01-01",
    });
  });
});

describe("rapports-presentation — sections", () => {
  it("construit la section performance complète", () => {
    const section = buildSectionPerformance(perf());
    expect(section.kpis[0]).toEqual({
      libelle: "kpiCa",
      valeur: "€100000",
      note: "var:100000/80000",
    });
    expect(section.kpis.some((kpi) => kpi.libelle === "kpiOccupationADate")).toBe(true);
    expect(
      section.kpis.find((kpi) => kpi.libelle === "kpiDuree")?.valeur,
    ).toBe("4.2 uniteNuits");
    expect(
      section.kpis.find((kpi) => kpi.libelle === "kpiLeadTime")?.valeur,
    ).toBe("12.5 uniteJours");
    expect(section.serie[0]).toEqual({
      cle: "2026-04",
      libelle: "mois:2026-04",
      caCentimes: 40_000,
      occupation: 0.4,
      nuits: 12,
    });
    expect(section.mixCanal[0]).toMatchObject({ canal: "direct", part: "70 %" });
    expect(section.extras).toEqual({
      total: "€5000",
      tauxAttache: "50 %",
      panier: "€2500",
    });
    expect(section.blocages).toMatchObject({ nuits: 4, taux: "10 %" });
    expect(section.blocages.motifs[0]).toEqual({
      motif: "travaux",
      nuits: 4,
      nombre: 1,
    });
    expect(section.alertes[0]).toMatchObject({ id: "a1", severite: "warn" });
    expect(section.parLogement[0].seuil).toBe("65 %");
    expect(section.parLogement[0].seuilNuits).toBe("12 uniteNuits");
    expect(section.parLogement[1].seuil).toBe("—");
    expect(section.parLogement[1].seuilNuits).toBe("—");
    expect(section.parZone[0].nom).toBe("Zone Une");
    expect(section.parZone[1].nom).toBe("z2");
    expect(section.parZone[2].id).toBe("sans-zone");
    expect(section.parZone[2].nom).toBe("sansZone");
    expect(section.recouvrement.dso).toBe("12.5 uniteJours");
    expect(section.recouvrement.rapprochement.ecart).toBe("0.12 %");
    expect(section.releves).toMatchObject({ envoyes: 4, consultes: 3, echecs: 1 });
    expect(section.occupationSemaine[0]).toEqual({ libelle: "lun", valeur: 0 });
    expect(section.occupationSemaine[7]).toEqual({ libelle: "8", valeur: 70 });
    expect(section.gap).toEqual({ nuits: 6, potentiel: "€48000" });
  });

  it("remplace par un tiret les valeurs absentes de performance", () => {
    const base = perfContext();
    base.indicateursADate = null;
    base.indicateurs.dureeMoyenneNuits = null;
    base.indicateurs.leadTimeMoyenJours = null;
    base.panierExtrasCentimes = null;
    base.dsoJours = null;
    base.dernierImport = null;
    base.delaiMoyenPaiementProprietaire = null;
    base.occupationSemaine = [];
    const section = buildSectionPerformance(base as unknown as ContextePerf);
    expect(section.kpis).toHaveLength(8);
    expect(section.kpis.some((kpi) => kpi.libelle === "kpiOccupationADate")).toBe(false);
    expect(
      section.kpis.find((kpi) => kpi.libelle === "kpiDuree")?.valeur,
    ).toBe("—");
    expect(
      section.kpis.find((kpi) => kpi.libelle === "kpiLeadTime")?.valeur,
    ).toBe("—");
    expect(section.extras.panier).toBe("—");
    expect(section.recouvrement.dso).toBe("—");
    expect(section.recouvrement.rapprochement.ecart).toBe("—");
    expect(section.payouts.delaiMoyen).toBe("—");
  });

  it("construit la section demande complète", () => {
    const section = buildSectionDemande(demande());
    expect(section.demande.pickup).toMatchObject({
      nombre: 2,
      ca: "€40000",
      variation: "+1 pickupVariation",
    });
    expect(section.demande.panierParVoyageur).toBe("€15000");
    expect(section.demande.pagesVues).toBe("120");
    expect(section.demande.soumissions).toBe("8");
    expect(section.demande.campagnes[0]).toEqual({
      source: "—",
      campagne: "—",
      sessions: "0",
      conversions: "0",
      revenu: "€0",
    });
    expect(section.demande.campagnes[1]).toMatchObject({
      source: "google",
      campagne: "marque",
    });
    expect(section.demande.parCanal[0]).toMatchObject({
      canal: "direct",
      tauxAnnulation: "33.3 %",
      ca: "€50000",
    });
    expect(section.demande.tauxRecurrence).toBe("50 %");
    expect(section.demande.ltv).toBe("€45000");
    expect(section.demande.ltvRecurrents).toBe("€60000");
    expect(section.demande.motifsRefus[0]).toEqual({
      motif: "motifSansRaison",
      nombre: "1",
    });
    expect(section.demande.motifsRefus[1]!.motif).toBe("dates");
    expect(section.demande.promotions[0]).toMatchObject({ code: "PROMO", part: "20 %" });
    expect(section.demande.dureeMoyenne).toBe("4.2 uniteNuits");
  });

  it("remplace par un tiret les valeurs absentes de demande", () => {
    const base = demandeContext();
    base.panierVoyageurCentimes = null;
    base.pickup7 = [{ id: "a" }];
    base.pickup7Precedent = [{ id: "b" }, { id: "c" }];
    base.indicateurs = {
      annulations: 0,
      tauxAnnulation: null,
      panierMoyenCentimes: null,
      dureeMoyenneNuits: null,
      leadTimeMoyenJours: null,
    };
    base.blocDemande.clientsTotal = 0;
    base.blocDemande.clientsRecurrents = 0;
    base.blocDemande.fidelisation = {
      ltvMoyenneCentimes: null,
      ltvRecurrentsCentimes: null,
      partCaRecurrents: null,
    };
    base.entonnoirSuivi = { parType: {} };
    base.campagnesSuivi = [];
    const section = buildSectionDemande(base as unknown as ContexteDemande);
    expect(section.demande.pickup.variation).toBe("-1 pickupVariation");
    expect(section.demande.panierParVoyageur).toBe("—");
    expect(section.demande.pagesVues).toBe("0");
    expect(section.demande.soumissions).toBe("0");
    expect(section.demande.tauxRecurrence).toBe("—");
    expect(section.demande.ltv).toBe("—");
    expect(section.demande.ltvRecurrents).toBe("—");
    expect(section.demande.dureeMoyenne).toBe("—");
    expect(section.demande.leadTime).toBe("—");
  });

  it("construit la section exploitation complète", () => {
    const section = buildSectionExploitation(exploitation());
    expect(section.exploitation.mttrJours).toBe("2.5 uniteJours");
    expect(section.exploitation.delaiPremiereReponse).toBe("1.5 h");
    expect(section.exploitation.menagesRetardDetail[0]).toMatchObject({
      id: "m2",
      logement: "l2",
      arrivee: "—",
    });
    expect(section.exploitation.menagesRetardDetail[1]).toMatchObject({
      id: "m1",
      logement: "Logement Un",
      arrivee: "2026-05-03",
      checklist: "2/2",
    });
    expect(section.exploitation.missions).toMatchObject({
      dureeMoyenne: "35 min",
      ecartMoyen: "+15 min",
    });
    expect(section.exploitation.accesSerrure.detail[0]!.logement).toBe("Logement Un");
    expect(section.exploitation.accesSerrure.detail[1]!.logement).toBe("l2");
    expect(section.exploitation.menageScoreMoyen).toBe("4.5");
    expect(section.exploitation.menageDureeMoyenne).toBe("37.5 min");
    expect(section.exploitation.menageCoutParSejour).toBe("€4000");
    expect(section.exploitation.menagesDetail[0]).toMatchObject({
      scoreMoyen: "4.5",
      dureeMoyenne: "40 min",
    });
    expect(section.exploitation.menagesDetail[1]).toMatchObject({
      scoreMoyen: "—",
      dureeMoyenne: "—",
    });
    expect(section.exploitation.tauxCapture).toBe("20 %");
    expect(section.exploitation.avisNoteMoyenne).toBe("4.5");
    expect(section.exploitation.avisParLogementSource[0]).toMatchObject({
      logement: "Logement Un",
      source: "Direct",
      moyenne: "4.5 / 5",
      tauxReponse: "100 %",
    });
    expect(section.exploitation.avisParLogementSource[1]).toMatchObject({
      logement: "l2",
      source: "Airbnb",
      moyenne: "—",
      tauxReponse: "—",
    });
    expect(section.exploitation.qualiteAnnonces).toMatchObject({
      total: 2,
      scoreMoyen: "75 %",
      manquantesTotal: 2,
    });
    expect(section.exploitation.qualiteAnnonces.mentions[0]!.taux).toBe("—");
    expect(section.exploitation.qualiteAnnonces.mentions[1]!.taux).toBe("50 %");
    expect(section.exploitation.qualiteAnnonces.lignes[0]).toMatchObject({
      dpeGes: "✓",
      enregistrement: "✓",
      manquantes: "—",
    });
    expect(section.exploitation.qualiteAnnonces.lignes[1]).toMatchObject({
      dpeGes: "—",
      enregistrement: "—",
      manquantes: "DPE, Photos",
    });
    expect(section.exploitation.rgpd).toMatchObject({
      pourcentage: "50 %",
      manquantsNombre: 2,
      manquants: "Prospection, Archivage",
    });
    expect(section.exploitation.questionnaires.moyenne).toBe("4.3 / 5");
    expect(section.exploitation.questionnaires.criteres[0]).toMatchObject({
      libelle: "Propreté",
      moyenne: "4.6 / 5",
    });
    expect(section.exploitation.questionnaires.criteres[1].moyenne).toBe("—");
    expect(section.exploitation.questionnaires.serie[0]).toMatchObject({
      moyenne: "4.2 / 5",
      valeur: 4.2,
    });
    expect(section.exploitation.questionnaires.serie[0]!.libelle).toBe(
      "F:2026-04-15T12:00:00.000Z:fr:short",
    );
    expect(section.exploitation.questionnaires.serie[1]).toMatchObject({
      moyenne: "—",
      valeur: 0,
    });
    expect(section.exploitation.avisTauxReponse).toBe("50 %");
    expect(section.exploitation.avisDelaiReponse).toBe("2 uniteJours");
    expect(section.exploitation.nationalites[0]!.part).toBe("50 %");
    expect(section.exploitation.fichesTaux).toBe("50 %");
    expect(section.exploitation.taxeSejour).toBe("€1200");
    expect(section.exploitation.taxeSejourAttendue).toBe("€1000");
    expect(section.exploitation.taxeSejourEcart).toBe("€200");
    expect(section.exploitation.intervenants[0]).toMatchObject({
      nom: "Presta Un",
      score: "85/100",
      qualite: "90 %",
      ponctualite: "95 %",
    });
    expect(section.exploitation.intervenants[1]).toMatchObject({
      nom: "u2",
      score: "—",
      qualite: "—",
      ponctualite: "—",
    });
    expect(section.exploitation.incidents[0]!.ref).toBe("INC-1");
  });

  it("remplace par un tiret les valeurs absentes d'exploitation", () => {
    const base = exploitationContext();
    base.bloc.mttrJours = null;
    base.bloc.delaiMoyenReponseMinutes = null;
    base.bloc.menageScores = [];
    base.bloc.menageDurees = [];
    base.indicateurs = { sejours: 0 };
    base.bloc.cautionsMontantTotal = 0;
    base.bloc.avisNotes = [];
    base.bloc.avisDelais = [];
    base.bloc.avisPeriodeCount = 0;
    base.bloc.fichesPeriodeCount = 0;
    base.bloc.missionsResume = {
      total: 0,
      terminees: 0,
      preuves: { refusees: 0, tauxRefus: null },
      dureeMoyenneMinutes: null,
      ecartMoyenMinutes: null,
    };
    base.qualite.qualiteAnnonces.scoreMoyen = null;
    base.qualite.questionnaireMoyenne = null;
    base.qualite.rgpdResume.manquants = [];
    base.qualite.taxeSejourAttendue = null;
    const section = buildSectionExploitation(base as unknown as ContexteExploitation);
    expect(section.exploitation.mttrJours).toBe("—");
    expect(section.exploitation.delaiPremiereReponse).toBe("—");
    expect(section.exploitation.menageScoreMoyen).toBe("—");
    expect(section.exploitation.menageDureeMoyenne).toBe("—");
    expect(section.exploitation.menageCoutParSejour).toBe("—");
    expect(section.exploitation.tauxCapture).toBe("—");
    expect(section.exploitation.avisNoteMoyenne).toBe("—");
    expect(section.exploitation.avisTauxReponse).toBe("—");
    expect(section.exploitation.avisDelaiReponse).toBe("—");
    expect(section.exploitation.fichesTaux).toBe("—");
    expect(section.exploitation.taxeSejourAttendue).toBe("—");
    expect(section.exploitation.taxeSejourEcart).toBe("—");
    expect(section.exploitation.rgpd.manquants).toBe("—");
    expect(section.exploitation.questionnaires.moyenne).toBe("—");
    expect(section.exploitation.qualiteAnnonces.scoreMoyen).toBe("—");
    expect(section.exploitation.missions).toMatchObject({
      dureeMoyenne: "—",
      ecartMoyen: "—",
    });
  });

  it("formate les délais courts et les écarts négatifs", () => {
    const base = exploitationContext();
    base.bloc.delaiMoyenReponseMinutes = 45;
    base.bloc.missionsResume = {
      total: 1,
      terminees: 1,
      preuves: { refusees: 0, tauxRefus: null },
      dureeMoyenneMinutes: 20,
      ecartMoyenMinutes: -2,
    };
    const section = buildSectionExploitation(base as unknown as ContexteExploitation);
    expect(section.exploitation.delaiPremiereReponse).toBe("45 min");
    expect(section.exploitation.missions.ecartMoyen).toBe("-2 min");
  });

  it("expose la section qualité seule", () => {
    const qualite = buildSectionExploitationQualite(exploitation());
    expect(qualite.qualiteAnnonces.total).toBe(2);
    expect(qualite.questionnaires.total).toBe(2);
    expect(qualite.rgpd.auditFamilles).toEqual([
      { famille: "rgpd", nombre: 3 },
      { famille: "donnees", nombre: 2 },
    ]);
    expect(qualite.incidents).toHaveLength(1);
  });
});
