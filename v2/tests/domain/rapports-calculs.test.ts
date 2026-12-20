import { describe, expect, it } from "vitest";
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
  construireSemainesCalendrier,
  filtrerAucunOuDans,
  filtrerPerimetreRapports,
  filtrerReservationsPickup,
  moyenne,
  nombreMoisPourPeriode,
  resumerPickup7,
  sommerParLogement,
  versBlocageStat,
  versReservationStat,
  type ImpayeAlerte,
  type LigneBlocageBrute,
  type LigneLogementBrute,
  type LigneReleveCalculee,
  type LigneReservationBrute,
} from "@/domain/rapports-calculs";

const PERIODE = { debut: "2027-01-01", fin: "2027-01-08" };
const jourParis = (date: Date) => date.toISOString().slice(0, 10);

const resa = (
  overrides: Partial<LigneReservationBrute> & Record<string, unknown> = {},
): LigneReservationBrute => ({
  id: "resa-1",
  logementId: "L1",
  debut: "2027-01-02",
  fin: "2027-01-05",
  statut: "confirmee",
  montantCentimes: 30_000,
  source: "direct",
  ...overrides,
});

const logement = (
  id: string,
  nom = `Logement ${id}`,
  zoneId: string | null = null,
): LigneLogementBrute => ({ id, nom, statut: "actif", zoneId });

const ligneReleve = (
  overrides: Partial<LigneReleveCalculee> = {},
): LigneReleveCalculee => ({
  logementId: "L1",
  logementNom: "Villa A",
  sejours: 1,
  nuits: 3,
  nuitsDisponibles: 10,
  occupation: 0.3,
  adrCentimes: 10_000,
  revparCentimes: 3_000,
  caCentimes: 30_000,
  extrasCentimes: 1_000,
  caTotalCentimes: 31_000,
  gapNuits: 1,
  gapPotentielCentimes: 10_000,
  commissionCentimes: 100,
  commissionCanalCentimes: 0,
  fraisCanalCentimes: 0,
  chargesCentimes: 500,
  coutMenageCentimes: 1_000,
  depensesCentimes: 200,
  coutEntretienCentimes: 0,
  coutSinistresCentimes: 0,
  netCentimes: 29_000,
  coutParNuitCentimes: 500,
  seuilRentabilite: { nuitsNecessaires: 5, tauxOccupation: 0.5 },
  ...overrides,
});

const impaye = (overrides: Partial<ImpayeAlerte> = {}): ImpayeAlerte => ({
  ref: "FAC-1",
  montantCentimes: 1_000,
  exigibleLe: "2027-01-02",
  joursRetard: 10,
  clientNom: "Alice",
  ...overrides,
});

describe("converters et petits calculs", () => {
  it("projette une réservation brute, avec ou sans valeurs optionnelles", () => {
    expect(
      versReservationStat(
        resa({
          voyageurs: 3,
          commissionCanalCentimes: 1_500,
          fraisCanalCentimes: 300,
          createdAt: new Date("2026-12-20T10:00:00Z"),
        }),
        jourParis,
      ),
    ).toEqual({
      id: "resa-1",
      logementId: "L1",
      debut: "2027-01-02",
      voyageurs: 3,
      fin: "2027-01-05",
      statut: "confirmee",
      montantCentimes: 30_000,
      commissionCanalCentimes: 1_500,
      fraisCanalCentimes: 300,
      source: "direct",
      createdAtJour: "2026-12-20",
    });
    expect(
      versReservationStat(
        resa({
          voyageurs: null,
          commissionCanalCentimes: null,
          fraisCanalCentimes: null,
          createdAt: null,
        }),
        jourParis,
      ),
    ).toMatchObject({
      voyageurs: undefined,
      commissionCanalCentimes: undefined,
      fraisCanalCentimes: undefined,
      createdAtJour: null,
    });
  });

  it("projette un blocage", () => {
    expect(
      versBlocageStat({ logementId: "L1", debut: "2027-01-01", fin: "2027-01-02" }),
    ).toEqual({ logementId: "L1", debut: "2027-01-01", fin: "2027-01-02" });
  });

  it("dérive le canal de la source", () => {
    expect(canalDepuisSource("promo:PRINTEMPS")).toBe("promo");
    expect(canalDepuisSource("utm:newsletter")).toBe("utm");
    expect(canalDepuisSource("demande:42")).toBe("demande");
    expect(canalDepuisSource("direct")).toBe("direct");
  });

  it("calcule une moyenne arrondie, ou null sans valeur", () => {
    expect(moyenne([])).toBeNull();
    expect(moyenne([1, 2, 4])).toBe(2.3);
  });

  it("filtre le périmètre et conserve les lignes sans logement", () => {
    const ids = new Set(["L1"]);
    expect(
      filtrerPerimetreRapports(
        [resa({ logementId: "L1" }), resa({ logementId: "L2" })],
        ids,
      ),
    ).toHaveLength(1);
    expect(
      filtrerAucunOuDans(
        [
          resa({ logementId: "L1" }),
          resa({ logementId: "L2" }),
          resa({ logementId: null as unknown as string }),
        ],
        ids,
      ),
    ).toHaveLength(2);
  });

  it("résume le pickup 7 jours et la fenêtre précédente", () => {
    const reservation = (jour: string, montantCentimes: number) =>
      resa({
        montantCentimes,
        createdAt: new Date(`${jour}T10:00:00Z`),
      });
    const resultat = resumerPickup7(
      [
        reservation("2027-01-08", 1_000),
        reservation("2027-01-10", 2_000),
        reservation("2027-01-15", 4_000),
        reservation("2027-01-01", 8_000),
        reservation("2027-01-05", 16_000),
        reservation("2027-01-03", 32_000),
        reservation("2026-12-20", 64_000),
      ],
      "2027-01-10",
      jourParis,
    );
    expect(resultat.pickup7).toHaveLength(4);
    expect(resultat.pickup7Precedent).toHaveLength(1);
    expect(resultat.pickup7CaCentimes).toBe(51_000);
  });

  it("somme par logement en ignorant les nulls", () => {
    const carte = sommerParLogement(
      [
        { logementId: "L1", valeur: 100 },
        { logementId: "L1", valeur: 200 },
        { logementId: "L1", valeur: null },
        { logementId: "L2", valeur: null },
      ],
      (ligne) => ligne.valeur,
    );
    expect(carte.get("L1")).toBe(300);
    expect(carte.has("L2")).toBe(false);
  });

  it("calcule les coûts et extras de la période", () => {
    const resultat = calculerCoutsExtras(
      [
        { reservationId: "resa-1", montantCentimes: 1_000 },
        { reservationId: "resa-9", montantCentimes: 500 },
        { reservationId: "resa-1", logementId: "L2", montantCentimes: 250 },
      ],
      [
        resa({ id: "resa-1", logementId: "L1" }),
        resa({
          id: "resa-2",
          logementId: "L1",
          debut: "2026-12-20",
          fin: "2026-12-22",
        }),
        resa({
          id: "resa-3",
          logementId: "L1",
          debut: "2027-01-10",
          fin: "2027-01-12",
        }),
        resa({ id: "resa-4", logementId: "L1", statut: "annulee" }),
      ],
      [
        { logementId: "L1", coutCentimes: 2_000 },
        { logementId: "L1", coutCentimes: null },
      ],
      [
        { logementId: "L1", montantCentimes: 700 },
        { logementId: null, montantCentimes: 900 },
      ],
      [{ logementId: "L1", coutCentimes: 400 }],
      [
        { logementId: "L1", montantEstimeCentimes: 5_000, montantIndemniseCentimes: 2_000 },
        { logementId: "L1", montantEstimeCentimes: 300, montantIndemniseCentimes: null },
        { logementId: "L1", montantEstimeCentimes: 100, montantIndemniseCentimes: 900 },
      ],
      PERIODE,
    );
    expect(resultat.extrasParLogement.get("L1")).toBe(1_000);
    expect(resultat.extrasParLogement.get("L2")).toBe(250);
    expect(resultat.extrasTotalCentimes).toBe(1_750);
    expect(resultat.tauxAttacheExtras).toBe(1);
    expect(resultat.panierExtrasCentimes).toBe(1_750);
    expect(resultat.menagesParLogement.get("L1")).toBe(2_000);
    expect(resultat.depensesParLogement.get("L1")).toBe(700);
    expect(resultat.entretiensParLogement.get("L1")).toBe(400);
    expect(resultat.sinistresParLogement.get("L1")).toBe(3_300);
  });

  it("calcule les extras sans séjour rattaché (taux 0, panier null)", () => {
    const resultat = calculerCoutsExtras(
      [{ reservationId: "resa-hors-periode", montantCentimes: 500 }],
      [resa({ id: "resa-hors-periode", debut: "2027-02-01", fin: "2027-02-03" })],
      [{ logementId: "L1", coutCentimes: 100 }],
      [],
      [],
      [{ logementId: "L1", montantEstimeCentimes: 0, montantIndemniseCentimes: 0 }],
      PERIODE,
    );
    expect(resultat.tauxAttacheExtras).toBeNull();
    expect(resultat.panierExtrasCentimes).toBeNull();
  });

  it("déduit le nombre de mois d'une période", () => {
    expect(nombreMoisPourPeriode("trimestre", PERIODE)).toBe(3);
    expect(nombreMoisPourPeriode("annee", PERIODE)).toBe(12);
    expect(nombreMoisPourPeriode("mois", PERIODE)).toBe(1);
    expect(nombreMoisPourPeriode("libre", { debut: "2027-01-01", fin: "2027-03-02" })).toBe(2);
  });
});
describe("impayés, encaissement et trésorerie", () => {
  it("construit les alertes d'impayés avec ou sans réservation connue", () => {
    const alertes = construireImpayesAlertes(
      [
        { reservationId: "r1", montantCentimes: 1_000, exigibleLe: "2027-01-02" },
        { reservationId: "r2", montantCentimes: 2_000, exigibleLe: "2027-01-10" },
        { reservationId: "r9", montantCentimes: 3_000, exigibleLe: "2026-12-20" },
      ],
      [
        { id: "r1", ref: "REF-1", clientNom: "Alice" },
        { id: "r2", ref: undefined, clientNom: null },
      ],
      "2027-01-05",
    );
    expect(alertes[0]).toMatchObject({
      ref: "REF-1",
      clientNom: "Alice",
      joursRetard: 3,
    });
    expect(alertes[1]).toMatchObject({
      ref: "r2",
      clientNom: null,
      joursRetard: 0,
    });
    expect(alertes[2]).toMatchObject({ ref: "r9", clientNom: null, joursRetard: 16 });
  });

  it("calcule l'encaissement avec la balance âgée complète", () => {
    const resultat = calculerEncaissement(
      [{ montantTtcCentimes: 10_000 }],
      [{ montantCentimes: 4_000 }],
      [
        impaye({ joursRetard: 10, montantCentimes: 100 }),
        impaye({ joursRetard: 45, montantCentimes: 200 }),
        impaye({ joursRetard: 75, montantCentimes: 300 }),
        impaye({ joursRetard: 120, montantCentimes: 400 }),
      ],
      { debut: "2027-01-01", fin: "2027-01-11" },
    );
    expect(resultat.tauxRecouvrement).toBe(0.4);
    expect(resultat.balanceAgee.map((tranche) => tranche.montantCentimes)).toEqual([
      100, 200, 300, 400,
    ]);
    expect(resultat.balanceAgee.map((tranche) => tranche.nombre)).toEqual([
      1, 1, 1, 1,
    ]);
    expect(resultat.dsoJours).toBe(1);
  });

  it("gère l'encaissement sans facture ni période de jours", () => {
    const sansFacture = calculerEncaissement(
      [],
      [],
      [],
      { debut: "2027-01-01", fin: "2027-01-11" },
    );
    expect(sansFacture.tauxRecouvrement).toBeNull();
    expect(sansFacture.dsoJours).toBeNull();
    const sansJours = calculerEncaissement(
      [{ montantTtcCentimes: 10_000 }],
      [],
      [impaye()],
      { debut: "2027-01-01", fin: "2027-01-01" },
    );
    expect(sansJours.dsoJours).toBeNull();
  });

  it("calcule la trésorerie, les relances et les rapprochements", () => {
    const resultat = calculerTresorerie(
      [
        { montantCentimes: 1_000, exigibleLe: "2027-01-05" },
        { montantCentimes: 2_000, exigibleLe: "2027-02-20" },
        { montantCentimes: 3_000, exigibleLe: "2027-04-01" },
      ],
      "2027-01-01",
      [{ factureId: "f1" }, { factureId: "f2" }],
      [{ factureId: "f1" }, { factureId: null }],
      [
        {
          statut: "paye",
          datePaiement: "2027-01-05",
          createdAt: new Date("2027-01-03T10:00:00Z"),
        },
        {
          statut: "paye",
          datePaiement: "2027-01-02",
          createdAt: new Date("2027-01-05T10:00:00Z"),
        },
        {
          statut: "paye",
          datePaiement: null,
          createdAt: new Date("2027-01-05T10:00:00Z"),
        },
        {
          statut: "en_attente",
          datePaiement: null,
          createdAt: new Date("2027-01-05T10:00:00Z"),
        },
        {
          statut: "valide",
          datePaiement: null,
          createdAt: new Date("2027-01-05T10:00:00Z"),
        },
        {
          statut: "annule",
          datePaiement: null,
          createdAt: new Date("2027-01-05T10:00:00Z"),
        },
      ],
      [{ statut: "envoye" }, { statut: "consulte" }, { statut: "telecharge" }, { statut: "echec" }],
      [{ lignesRapprochees: 8, lignesOrphelines: 2, ecartBp: 15 }],
    );
    expect(resultat.tranchesTresorerie.map((t) => t.montantCentimes)).toEqual([
      1_000, 2_000, 3_000,
    ]);
    expect(resultat.tresorerieTotale).toBe(6_000);
    expect(resultat.tauxRecuperationRelances).toBe(0.5);
    expect(resultat.payoutsPayesCount).toBe(2);
    expect(resultat.delaiMoyenPaiementProprietaire).toBe(1.6);
    expect(resultat.payoutsEnAttenteCount).toBe(2);
    expect(resultat.tauxConsultationReleves).toBeCloseTo(2 / 3, 5);
    expect(resultat.tauxRapprochement).toBe(0.8);
    expect(resultat.dernierImport?.ecartBp).toBe(15);
  });

  it("gère la trésorerie sans donnée", () => {
    const resultat = calculerTresorerie([], "2027-01-01", [], [], [], [], []);
    expect(resultat.tresorerieTotale).toBe(0);
    expect(resultat.tauxRecuperationRelances).toBeNull();
    expect(resultat.delaiMoyenPaiementProprietaire).toBeNull();
    expect(resultat.tauxConsultationReleves).toBeNull();
    expect(resultat.dernierImport).toBeNull();
    expect(resultat.lignesRapprochees).toBe(0);
    expect(resultat.tauxRapprochement).toBeNull();
  });

  it("calcule le relevé par logement avec mandat ou sans", () => {
    const lignes = calculerLignesReleve(
      [logement("L1", "Villa A"), logement("L2", "Villa B")],
      new Map([["L1", { commissionBp: 2_000, chargesMensuellesCentimes: 5_000 }]]),
      [
        resa({
          id: "resa-1",
          logementId: "L1",
          commissionCanalCentimes: 1_500,
          fraisCanalCentimes: 300,
          voyageurs: 2,
          createdAtJour: "2026-12-20",
        }),
        resa({
          id: "resa-2",
          logementId: "L1",
          debut: "2027-01-06",
          fin: "2027-01-08",
          montantCentimes: 10_000,
        }),
        resa({ id: "resa-3", logementId: "L9" }),
        { logementId: "L1", debut: "2027-01-01", fin: "2027-01-02", statut: "confirmee", montantCentimes: 1 },
      ] as unknown as Parameters<typeof calculerLignesReleve>[2],
      [{ logementId: "L1", debut: "2027-01-01", fin: "2027-01-02" }],
      new Map([["L1", 2_000]]),
      new Map([["L1", 1_000]]),
      new Map([["L1", 500]]),
      new Map([["L1", 400]]),
      new Map([["L1", 300]]),
      1,
      PERIODE,
    );
    const l1 = lignes[0]!;
    const l2 = lignes[1]!;
    expect(l1.logementId).toBe("L1");
    expect(l1.commissionCanalCentimes).toBe(1_500);
    expect(l1.fraisCanalCentimes).toBe(300);
    expect(l1.extrasCentimes).toBe(2_000);
    expect(l1.chargesCentimes).toBe(5_000);
    expect(l2.logementId).toBe("L2");
    expect(l2.commissionCentimes).toBe(0);
    expect(l2.chargesCentimes).toBe(0);
    expect(l2.extrasCentimes).toBe(0);
    expect(l2.adrCentimes).toBeNull();
    expect(l2.gapPotentielCentimes).toBe(0);
  });

  it("totalise et classe les relevés", () => {
    const lignes = [
      ligneReleve({ logementId: "L1", caTotalCentimes: 31_000 }),
      ligneReleve({ logementId: "L2", caTotalCentimes: 62_000, gapNuits: 2, gapPotentielCentimes: 20_000 }),
    ];
    const totaux = calculerTotauxEtClassement(lignes);
    expect(totaux.totalCaCentimes).toBe(93_000);
    expect(totaux.gapNuitsTotal).toBe(3);
    expect(totaux.gapPotentielTotal).toBe(30_000);
    expect(totaux.classement[0]!.logementId).toBe("L2");
    expect(totaux.classement[0]!.partCa).toBeCloseTo(62_000 / 93_000, 6);
    const vide = calculerTotauxEtClassement([
      ligneReleve({ caTotalCentimes: 0 }),
    ]);
    expect(vide.classement[0]!.partCa).toBeNull();
  });

  it("agrège par zone avec ou sans nom fourni", () => {
    const lignes = [
      ligneReleve({ logementId: "L1" }),
      ligneReleve({ logementId: "L1b" }),
      ligneReleve({ logementId: "L2", nuits: 0, nuitsDisponibles: 0, occupation: null }),
      ligneReleve({ logementId: "L3", caTotalCentimes: 5_000 }),
      ligneReleve({ logementId: "L4", nuits: 0, nuitsDisponibles: 0, occupation: null }),
    ];
    const logements = [
      logement("L1", "A", "z1"),
      logement("L1b", "B", "z1"),
      logement("L2", "C", null),
      logement("L3", "D", "z2"),
    ];
    const zones = calculerParZone(
      lignes,
      logements,
      [{ id: "z1", nom: "Zone 1" }],
      96_000,
    );
    const sansZone = zones.find((zone) => zone.zoneId === "")!;
    expect(sansZone.logements).toBe(2);
    expect(sansZone.nom).toBe("");
    expect(sansZone.occupation).toBeNull();
    const zone1 = zones.find((zone) => zone.zoneId === "z1")!;
    expect(zone1.nom).toBe("Zone 1");
    expect(zone1.logements).toBe(2);
    const zone2 = zones.find((zone) => zone.zoneId === "z2")!;
    expect(zone2.nom).toBe("z2");
    const nommees = calculerParZone(
      lignes,
      logements,
      [],
      0,
      new Map([
        ["z1", "Zone Un"],
        ["z2", "Zone Deux"],
      ]),
    );
    expect(nommees.find((zone) => zone.zoneId === "z1")!.nom).toBe("Zone Un");
    expect(nommees.find((zone) => zone.zoneId === "z2")!.nom).toBe("Zone Deux");
    expect(nommees[0]!.partCa).toBeNull();
  });

  it("construit les semaines du calendrier", () => {
    const semaines = construireSemainesCalendrier(
      [
        [null, "2027-01-05", "2027-01-06"],
        ["2027-01-07"],
      ],
      new Map([
        ["2027-01-05", { tauxOccupation: 0.5, nuitsVendues: 1, nuitsDisponibles: 2 }],
        ["2027-01-06", { tauxOccupation: null, nuitsVendues: 0, nuitsDisponibles: 0 }],
      ]),
    );
    expect(semaines[0]![0]).toBeNull();
    expect(semaines[0]![1]).toMatchObject({
      date: "2027-01-05",
      jour: 5,
      dansPeriode: true,
      tauxOccupation: 0.5,
      nuitsVendues: 1,
      nuitsDisponibles: 2,
    });
    expect(semaines[0]![2]).toMatchObject({ dansPeriode: true, tauxOccupation: null });
    expect(semaines[1]![0]).toMatchObject({ dansPeriode: false, nuitsVendues: 0 });
  });

  it("calcule le calendrier borné à la période ou au mois", () => {
    const borne = calculerCalendrierOccupation(
      "2027-01-15",
      { debut: "2027-01-10", fin: "2027-01-20" },
      1,
      [resa({ debut: "2027-01-11", fin: "2027-01-13" })] as unknown as Parameters<typeof calculerCalendrierOccupation>[3],
      [],
    );
    expect(borne.moisCalendrier).toBe("2027-01");
    expect(borne.semainesCalendrier.length).toBeGreaterThan(0);
    const moisEntier = calculerCalendrierOccupation(
      "2027-01-15",
      { debut: "2026-12-15", fin: "2027-02-10" },
      2,
      [resa({ debut: "2027-01-11", fin: "2027-01-13" })] as unknown as Parameters<typeof calculerCalendrierOccupation>[3],
      [{ logementId: "L1", debut: "2027-01-05", fin: "2027-01-07" }],
    );
    expect(moisEntier.occupationSemaine).toHaveLength(7);
  });
});
describe("bloc demande", () => {
  const idsLogements = new Set(["L1", "L2"]);

  const reservationsStats = [
    {
      logementId: "L1",
      debut: "2027-01-02",
      fin: "2027-01-05",
      statut: "confirmee",
      montantCentimes: 30_000,
      createdAtJour: "2026-12-20",
      voyageurs: 2,
    },
    {
      logementId: "L1",
      debut: "2027-01-03",
      fin: "2027-01-05",
      statut: "annulee",
      montantCentimes: 10_000,
      createdAtJour: "2026-12-20",
      voyageurs: 2,
    },
    {
      logementId: "L1",
      debut: "2026-12-20",
      fin: "2026-12-23",
      statut: "confirmee",
      montantCentimes: 10_000,
      createdAtJour: "2026-12-01",
      voyageurs: 1,
    },
    {
      logementId: "L1",
      debut: "2027-01-10",
      fin: "2027-01-12",
      statut: "confirmee",
      montantCentimes: 10_000,
      createdAtJour: "2026-12-28",
      voyageurs: 3,
    },
    {
      logementId: "L1",
      debut: "2027-01-04",
      fin: "2027-01-06",
      statut: "confirmee",
      montantCentimes: 12_000,
      createdAtJour: null,
      voyageurs: 0,
    },
    {
      logementId: "L1",
      debut: "2027-01-05",
      fin: "2027-01-07",
      statut: "confirmee",
      montantCentimes: 14_000,
      createdAtJour: "2026-12-30",
    },
  ] as unknown as Parameters<typeof calculerBlocDemande>[0];

  const reservationsPeriode = [
    resa({ source: "direct", montantCentimes: 10_000 }),
    resa({ source: "direct", statut: "annulee", montantCentimes: 5_000 }),
    resa({ source: "widget", statut: "brouillon", montantCentimes: 7_000 }),
    resa({ source: "promo:PRINTEMPS", montantCentimes: 20_000 }),
    resa({ source: "promo:PRINTEMPS", montantCentimes: 15_000 }),
    resa({ source: "promo:", montantCentimes: 5_000 }),
    resa({ source: "promo:ANNULE", statut: "annulee", montantCentimes: 9_000 }),
    resa({ source: "airbnb", montantCentimes: 8_000 }),
  ];

  it("calcule la demande complète de la période", () => {
    const resultat = calculerBlocDemande(
      reservationsStats,
      reservationsPeriode,
      [
        { clientEmail: "a@example.fr", montantCentimes: 10_000, statut: "confirmee" },
        { clientEmail: "a@example.fr", montantCentimes: 5_000, statut: "confirmee" },
        { clientEmail: null, montantCentimes: 5_000, statut: "confirmee" },
      ] as unknown as Parameters<typeof calculerBlocDemande>[2],
      100_000,
      [
        resa({ logementId: "L1", statut: "brouillon", montantCentimes: 1_000 }),
        resa({ logementId: "L1", statut: "annulee", montantCentimes: 2_000 }),
        resa({ logementId: "L1", statut: "confirmee", montantCentimes: 3_000 }),
        resa({ logementId: "L9", statut: "brouillon", montantCentimes: 9_999 }),
      ],
      [
        { logementId: "L1", statut: "appliquee" },
        { logementId: "L1", statut: "refusee" },
        { logementId: "L9", statut: "appliquee" },
      ],
      [
        {
          createdAt: new Date("2027-01-03T10:00:00Z"),
          logementId: "L1",
          statut: "convertie",
          motifRefus: null,
        },
        {
          createdAt: new Date("2026-12-20T10:00:00Z"),
          logementId: "L1",
          statut: "refusee",
          motifRefus: "Dates indisponibles",
        },
        {
          createdAt: new Date("2027-01-10T10:00:00Z"),
          logementId: "L1",
          statut: "refusee",
          motifRefus: "Dates indisponibles",
        },
        {
          createdAt: new Date("2027-01-04T10:00:00Z"),
          logementId: null,
          statut: "refusee",
          motifRefus: "  Trop   court ",
        },
        {
          createdAt: new Date("2027-01-05T10:00:00Z"),
          logementId: "L9",
          statut: "nouvelle",
          motifRefus: null,
        },
        {
          createdAt: new Date("2027-01-05T10:00:00Z"),
          logementId: "L2",
          statut: "refusee",
          motifRefus: "",
        },
      ] as unknown as Parameters<typeof calculerBlocDemande>[6],
      { visiteurs: 100, sessions: 50, parType: { conversion: 5, page_vue: 200 } },
      idsLogements,
      PERIODE,
    );
    expect(resultat.clientsTotal).toBe(1);
    expect(resultat.clientsRecurrents).toBe(1);
    expect(resultat.paniersCreesCount).toBe(3);
    expect(resultat.paniersOuverts).toHaveLength(1);
    expect(resultat.paniersPayesCount).toBe(1);
    expect(resultat.tauxRecuperationPaniers).toBe(1 / 3);
    expect(resultat.paniersOuvertsCentimes).toBe(1_000);
    expect(resultat.recosPeriodeCount).toBe(2);
    expect(resultat.recosAppliquees).toBe(1);
    expect(resultat.tauxAcceptationRecos).toBe(0.5);
    expect(resultat.conversions).toBe(5);
    expect(resultat.tauxConversion).toBe(0.1);
    expect(resultat.demandesPeriodeCount).toBe(3);
    expect(resultat.demandesConverties).toBe(1);
    expect(resultat.demandesRefusees).toBe(2);
    expect(resultat.tauxConversionDemandes).toBeCloseTo(1 / 3, 6);
    const direct = resultat.parCanal.find((canal) => canal.canal === "direct")!;
    expect(direct.sejours).toBe(1);
    expect(direct.annulations).toBe(1);
    expect(direct.tauxAnnulation).toBe(0.5);
    const widget = resultat.parCanal.find((canal) => canal.canal === "widget")!;
    expect(widget.tauxAnnulation).toBeNull();
    const promo = resultat.parCanal.find((canal) => canal.canal === "promo")!;
    expect(promo.sejours).toBe(3);
    const codes = resultat.promotions.map((promotion) => promotion.code).sort();
    expect(codes).toEqual(["PRINTEMPS", "promo"]);
    expect(resultat.promotions.find((p) => p.code === "PRINTEMPS")!.reservations).toBe(2);
    expect(resultat.promotions.every((p) => p.partCa !== null)).toBe(true);
  });

  it("gère la demande sans données exploitables", () => {
    const resultat = calculerBlocDemande(
      [],
      [resa({ source: "promo:VIDE", montantCentimes: 5_000 })],
      [],
      0,
      [],
      [],
      [],
      { visiteurs: 0, sessions: 0, parType: {} },
      idsLogements,
      PERIODE,
    );
    expect(resultat.tauxRecuperationPaniers).toBeNull();
    expect(resultat.tauxAcceptationRecos).toBeNull();
    expect(resultat.conversions).toBe(0);
    expect(resultat.tauxConversion).toBeNull();
    expect(resultat.demandesPeriodeCount).toBe(0);
    expect(resultat.tauxConversionDemandes).toBeNull();
    expect(resultat.promotions).toHaveLength(1);
    expect(resultat.promotions[0]!.partCa).toBeNull();
  });
});
describe("bloc exploitation", () => {
  type EntreeExploitation = Parameters<typeof calculerBlocExploitation>[0];
  const idsLogements = new Set(["L1", "L2"]);
  const logementNom = new Map([["L1", "Villa A"]]);
  const maintenantIso = "2027-01-06T12:00:00.000Z";

  const reservationsSerie: LigneReservationBrute[] = [
    resa({ id: "resa-1", debut: "2027-01-02", fin: "2027-01-05" }),
    resa({ id: "resa-noid", debut: "2027-01-03", fin: "2027-01-06" }),
    resa({ id: "resa-99", debut: "2027-01-04", fin: "2027-01-07" }),
    resa({ id: "resa-50", debut: "2026-12-28", fin: "2027-01-02" }),
    resa({ id: "resa-51", debut: "2027-01-10", fin: "2027-01-12" }),
    resa({ id: "resa-52", debut: "2027-01-03", fin: "2027-01-05", statut: "annulee" }),
    resa({ id: "resa-54", debut: "2027-01-04", fin: "2027-01-06", statut: "brouillon" }),
    {
      ...resa({ id: "resa-53", debut: "2027-01-02", fin: "2027-01-05" }),
      departConfirmeLe: "2027-01-05",
    } as unknown as LigneReservationBrute,
    resa({ id: "resa-55", debut: "2026-12-20", fin: "2026-12-25" }),
    resa({ id: "resa-56", debut: "2027-01-02", fin: "2027-01-08" }),
    resa({ id: "resa-57", debut: "2027-01-03", fin: "2027-01-06", statut: "en_sejour" }),
    resa({ id: "resa-58", debut: "2027-01-04", fin: "2027-01-06", statut: "terminee" }),
  ];
  const resaNoid: LigneReservationBrute = {
    logementId: "L1",
    debut: "2027-01-03",
    fin: "2027-01-06",
    statut: "confirmee",
    montantCentimes: 10_000,
    source: "direct",
  };
  reservationsSerie[1] = resaNoid;

  const entreeMain = {
    tickets: [
      {
        id: "t1",
        ref: "T-1",
        sujet: "Fuite",
        priorite: "urgente",
        statut: "ouvert",
        logementId: "L1",
        createdAt: new Date("2027-01-03T10:00:00Z"),
        updatedAt: new Date("2027-01-05T10:00:00Z"),
      },
      {
        id: "t2",
        ref: "T-2",
        sujet: "Chauffage",
        priorite: "haute",
        statut: "en_cours",
        logementId: null,
        createdAt: new Date("2027-01-04T10:00:00Z"),
        updatedAt: new Date("2027-01-06T10:00:00Z"),
      },
      {
        id: "t3",
        ref: "T-3",
        sujet: "Ampoule",
        priorite: "haute",
        statut: "ouvert",
        logementId: "L2",
        createdAt: new Date("2026-12-30T10:00:00Z"),
        updatedAt: new Date("2026-12-30T11:00:00Z"),
      },
      {
        id: "t4",
        ref: "T-4",
        sujet: "Résolu",
        priorite: "haute",
        statut: "resolu",
        logementId: "L1",
        createdAt: new Date("2027-01-02T10:00:00Z"),
        updatedAt: new Date("2027-01-04T10:00:00Z"),
      },
      {
        id: "t5",
        ref: "T-5",
        sujet: "Fermé vite",
        priorite: "haute",
        statut: "ferme",
        logementId: "L1",
        createdAt: new Date("2027-01-02T10:00:00Z"),
        updatedAt: new Date("2027-01-02T09:00:00Z"),
      },
      {
        id: "t6",
        ref: "T-6",
        sujet: "Hors période",
        priorite: "haute",
        statut: "ferme",
        logementId: "L2",
        createdAt: new Date("2027-01-10T10:00:00Z"),
        updatedAt: new Date("2027-01-11T10:00:00Z"),
      },
      {
        id: "t8",
        ref: "T-8",
        sujet: "Normale ouverte",
        priorite: "normale",
        statut: "ouvert",
        logementId: "L1",
        createdAt: new Date("2027-01-05T10:00:00Z"),
        updatedAt: new Date("2027-01-05T11:00:00Z"),
      },
      {
        id: "t7",
        ref: "T-7",
        sujet: "Fermé",
        priorite: "normale",
        statut: "ferme",
        logementId: "L1",
        createdAt: new Date("2027-01-02T10:00:00Z"),
        updatedAt: new Date("2027-01-03T10:00:00Z"),
      },
    ],
    fils: [
      { id: "fil-1", logementId: "L1" },
      { id: "fil-2", logementId: null },
      { id: "fil-3", logementId: "L2" },
      { id: "fil-4", logementId: "L1" },
      { id: "fil-5", logementId: "L1" },
    ],
    resumesFils: new Map<string, { nonLus: number }>([
      ["fil-1", { nonLus: 2 }],
      ["fil-2", { nonLus: undefined as unknown as number }],
    ]),
    messagesBruts: [
      { filId: "fil-1", logementId: "L1", sens: "entrant", createdAt: new Date("2027-01-02T08:00:00Z"), envoyeAt: null },
      { filId: "fil-1", logementId: "L1", sens: "sortant", createdAt: new Date("2027-01-02T09:00:00Z"), envoyeAt: new Date("2027-01-02T09:30:00Z") },
      { filId: "fil-1", logementId: null, sens: "sortant", createdAt: new Date("2027-01-02T07:00:00Z"), envoyeAt: null },
      { filId: "fil-2", logementId: "L1", sens: "entrant", createdAt: new Date("2027-01-03T08:00:00Z"), envoyeAt: null },
      { filId: "fil-2", logementId: "L1", sens: "sortant", createdAt: new Date("2027-01-03T07:00:00Z"), envoyeAt: null },
      { filId: "fil-3", logementId: "L9", sens: "entrant", createdAt: new Date("2027-01-04T08:00:00Z"), envoyeAt: null },
      { filId: null, logementId: null, sens: "sortant", createdAt: new Date("2027-01-04T08:00:00Z"), envoyeAt: null },
      { filId: "fil-4", logementId: "L1", sens: "sortant", createdAt: new Date("2027-01-04T08:00:00Z"), envoyeAt: new Date("2027-01-04T09:00:00Z") },
      { filId: "fil-5", logementId: "L1", sens: "entrant", createdAt: new Date("2027-01-05T08:00:00Z"), envoyeAt: null },
      { filId: "fil-5", logementId: "L1", sens: "sortant", createdAt: new Date("2027-01-05T09:00:00Z"), envoyeAt: null },
    ],
    menages: [
      {
        id: "me-1",
        ref: "M-1",
        logementId: "L1",
        reservationId: "resa-1",
        date: "2027-01-02",
        statut: "fait",
        taches: [{ fait: true }, { fait: true }],
        coutCentimes: 5_000,
        score: 4,
        dureeMinutes: 60,
        faitLe: new Date("2027-01-02T12:00:00Z"),
        probleme: null,
      },
      {
        id: "me-2",
        ref: "M-2",
        logementId: "L1",
        reservationId: "resa-1",
        date: "2027-01-04",
        statut: "planifie",
        taches: [{ fait: false }],
        coutCentimes: null,
        score: null,
        dureeMinutes: null,
        probleme: "retard",
      },
      {
        id: "me-3",
        ref: "M-3",
        logementId: "L3",
        reservationId: null,
        date: "2027-01-03",
        statut: "fait",
        taches: [],
        coutCentimes: 1_000,
        score: 3,
        dureeMinutes: 30,
        faitLe: new Date("2027-01-03T12:00:00Z"),
        probleme: null,
      },
      {
        id: "me-4",
        ref: "M-4",
        logementId: "L1",
        reservationId: "resa-1",
        date: "2027-01-01",
        statut: "fait",
        taches: [{ fait: true }],
        coutCentimes: 2_000,
        score: 5,
        dureeMinutes: 45,
        faitLe: new Date("2027-01-01T12:00:00Z"),
        probleme: null,
      },
      {
        id: "me-5",
        ref: "M-5",
        logementId: "L2",
        reservationId: null,
        date: "2027-01-03",
        statut: "fait",
        taches: [{ fait: true }],
        coutCentimes: 100,
        score: null,
        dureeMinutes: null,
        faitLe: new Date("2027-01-03T12:00:00Z"),
        probleme: null,
      },
    ],
    arriveeParReservation: new Map([["resa-1", "2027-01-02"]]),
    accesSerrure: [
      { logementId: "L1", statut: "actif", valideDe: "2027-01-01T00:00:00.000Z", valideA: "2027-01-02T00:00:00.000Z" },
      { logementId: "L1", statut: "actif", valideDe: "2027-01-01T00:00:00.000Z", valideA: "2027-02-01T00:00:00.000Z" },
      { logementId: "L2", statut: "revoque", valideDe: "2027-01-01T00:00:00.000Z", valideA: "2027-02-01T00:00:00.000Z" },
      { logementId: "L2", statut: "expire", valideDe: "2027-01-01T00:00:00.000Z", valideA: "2027-02-01T00:00:00.000Z" },
      { logementId: "L2", statut: "actif", valideDe: "2027-02-01T00:00:00.000Z", valideA: "2027-03-01T00:00:00.000Z" },
    ],
    missions: [
      { type: "menage", statut: "terminee", dureePrevueMinutes: null, debutReel: new Date("2027-01-02T10:00:00Z"), finReelle: new Date("2027-01-02T11:00:00Z"), preuveStatut: "validee" },
      { type: "maintenance", statut: "planifiee", dureePrevueMinutes: 90, debutReel: null, finReelle: null, preuveStatut: "a_soumettre" },
      { type: "accueil", statut: "en_cours", dureePrevueMinutes: null, debutReel: new Date("2027-01-03T10:00:00Z"), finReelle: null, preuveStatut: "refusee" },
      { type: "autre", statut: "annulee", dureePrevueMinutes: null, debutReel: null, finReelle: null, preuveStatut: "soumise" },
    ],
    cautions: [
      { montantCentimes: 50_000, montantRetenuCentimes: 5_000, montantCaptureCentimes: 10_000 },
      { montantCentimes: 10_000, montantRetenuCentimes: 0, montantCaptureCentimes: 0 },
    ],
    avisBruts: [
      { logementId: "L1", note: 5, reponse: "Merci", repondLe: new Date("2027-01-04T10:00:00Z"), createdAt: new Date("2027-01-03T10:00:00Z"), dateExterne: "2027-01-03", source: "airbnb" },
      { logementId: "L1", note: 3, reponse: "   ", repondLe: null, createdAt: new Date("2027-01-04T10:00:00Z"), dateExterne: null, source: undefined },
      { logementId: "L2", note: 4, reponse: null, repondLe: undefined as unknown as Date | null, createdAt: new Date("2027-01-05T10:00:00Z"), dateExterne: null, source: "direct" },
      { logementId: "L1", note: 2, reponse: "Ok", repondLe: new Date("2027-01-02T10:00:00Z"), createdAt: new Date("2027-01-05T10:00:00Z"), dateExterne: "2027-01-02", source: "direct" },
      { logementId: "L9", note: 1, reponse: null, repondLe: null, createdAt: new Date("2027-01-03T10:00:00Z"), dateExterne: "2027-01-03", source: "direct" },
      { logementId: "L1", note: 1, reponse: null, repondLe: null, createdAt: new Date("2026-12-20T10:00:00Z"), dateExterne: "2026-12-20", source: "direct" },
      { logementId: "L1", note: 1, reponse: null, repondLe: null, createdAt: new Date("2027-01-08T10:00:00Z"), dateExterne: "2027-01-08", source: "direct" },
    ],
    fichesBrutes: [
      { logementId: "L1", reservationId: "resa-1", nationalite: "france", verificationStatut: "verifiee", createdAt: new Date("2027-01-02T10:00:00Z") },
      { logementId: "L1", reservationId: "resa-2", nationalite: "FRANCE", verificationStatut: "brouillon", createdAt: new Date("2027-01-03T10:00:00Z") },
      { logementId: "L1", reservationId: "resa-3", nationalite: "   ", verificationStatut: "verifiee", createdAt: new Date("2027-01-04T10:00:00Z") },
      { logementId: "L1", reservationId: "resa-4", nationalite: "ESPAGNE", verificationStatut: "verifiee", createdAt: new Date("2026-12-31T10:00:00Z") },
      { logementId: "L1", reservationId: "resa-5", nationalite: "ESPAGNE", verificationStatut: "verifiee", createdAt: new Date("2027-01-10T10:00:00Z") },
      { logementId: "L9", reservationId: "resa-6", nationalite: "FRANCE", verificationStatut: "verifiee", createdAt: new Date("2027-01-03T10:00:00Z") },
    ],
    reservationsSerie,
    sinistres: [
      { montantEstimeCentimes: 20_000, montantIndemniseCentimes: 5_000 },
      { montantEstimeCentimes: 1_000, montantIndemniseCentimes: null },
    ],
    etatsBruts: [
      {
        logementId: "L1",
        date: "2027-01-03",
        lignes: [
          { bienId: null, qr: "q1", libelle: "X", etatReference: 5, prixReferenceCentimes: 1_500, etatConstate: null, manquant: true, commentaire: "" },
          { bienId: "b2", qr: "q2", libelle: "Y", etatReference: 4, prixReferenceCentimes: null, etatConstate: 3, manquant: false, commentaire: "usé" },
          { bienId: "b3", qr: "q3", libelle: "Z", etatReference: 3, prixReferenceCentimes: 100, etatConstate: null, manquant: false, commentaire: "" },
        ],
      },
      { logementId: "L1", date: "2026-12-25", lignes: [] },
      { logementId: "L1", date: "2027-01-08", lignes: [] },
      { logementId: "L9", date: "2027-01-03", lignes: [] },
    ],
    consommablesBruts: [
      { logementId: "L1", stock: 0, seuil: 5 },
      { logementId: "L1", stock: 2, seuil: 5 },
      { logementId: "L1", stock: 10, seuil: 5 },
      { logementId: "L9", stock: 0, seuil: 5 },
    ],
    entretiens: [{ coutCentimes: 4_000 }, { coutCentimes: 500 }],
    objetsBruts: [
      { logementId: "L1", statut: "envoye", fraisCentimes: 300 },
      { logementId: "L1", statut: "donne", fraisCentimes: 200 },
      { logementId: "L1", statut: "autre", fraisCentimes: 100 },
      { logementId: "L9", statut: "envoye", fraisCentimes: 999 },
    ],
    factures: [{ taxeSejourCentimes: 1_200 }, { taxeSejourCentimes: 300 }],
    logementsActifs: [logement("L1", "Villa A"), logement("L2", "Villa B")],
    logementNom,
    idsLogements,
    periode: PERIODE,
    dernierInclus: "2027-01-05",
    jourParisFn: jourParis,
    maintenantIso,
  } as unknown as EntreeExploitation;

  const entreeVide = {
    tickets: [],
    fils: [],
    resumesFils: new Map(),
    messagesBruts: [],
    menages: [],
    arriveeParReservation: new Map(),
    accesSerrure: [],
    missions: [],
    cautions: [],
    avisBruts: [],
    fichesBrutes: [],
    reservationsSerie: [],
    sinistres: [],
    etatsBruts: [],
    consommablesBruts: [],
    entretiens: [],
    objetsBruts: [],
    factures: [],
    logementsActifs: [],
    logementNom: new Map(),
    idsLogements: new Set<string>(),
    periode: PERIODE,
    dernierInclus: "2027-01-05",
    jourParisFn: jourParis,
    maintenantIso,
  } as unknown as EntreeExploitation;

  it("calcule le bloc exploitation complet", () => {
    const bloc = calculerBlocExploitation(entreeMain);
    expect(bloc.ticketsOuverts).toHaveLength(4);
    expect(bloc.incidentsUrgents).toHaveLength(3);
    expect(bloc.ticketsPeriodeCount).toBe(6);
    expect(bloc.mttrJours).toBe(1.3);
    expect(bloc.messagesNonLus).toBe(2);
    expect(bloc.filsSansLecture).toBe(1);
    expect(bloc.messagesEntrants).toBe(3);
    expect(bloc.messagesSortants).toBe(6);
    expect(bloc.filsCount).toBe(5);
    expect(bloc.menagesCount).toBe(5);
    expect(bloc.sinistresCount).toBe(2);
    expect(bloc.entretiensCount).toBe(2);
    expect(bloc.tauxReponseMessages).toBeCloseTo(2 / 3, 6);
    expect(bloc.delaiMoyenReponseMinutes).toBe(75);
    expect(bloc.departsNonConfirmes).toBe(6);
    expect(bloc.menagesDetail).toHaveLength(2);
    expect(bloc.menagesDetail[0]!.id).toBe("L1");
    expect(bloc.incidentsListe).toHaveLength(3);
    expect(bloc.incidentsListe.find((i) => i.id === "t1")!.logement).toBe("Villa A");
    expect(bloc.incidentsListe.find((i) => i.id === "t2")!.logement).toBe("");
    expect(bloc.incidentsListe.find((i) => i.id === "t3")!.logement).toBe("L2");
    expect(bloc.menageCoutTotal).toBe(8_100);
    expect(bloc.menageScores).toEqual([4, 3, 5]);
    expect(bloc.menageDurees).toEqual([60, 30, 45]);
    expect(bloc.cautionsMontantTotal).toBe(60_000);
    expect(bloc.cautionsRetenues).toBe(5_000);
    expect(bloc.cautionsCapturees).toBe(10_000);
    expect(bloc.avisPeriodeCount).toBe(4);
    expect(bloc.avisRepondus).toBe(2);
    expect(bloc.avisNotes).toEqual([5, 3, 4, 2]);
    expect(bloc.avisDelais).toHaveLength(1);
    expect(bloc.avisParLogementSource.length).toBeGreaterThan(0);
    expect(bloc.fichesPeriodeCount).toBe(3);
    expect(bloc.fichesVerifiees).toBe(2);
    expect(bloc.sejoursSansFiche).toBe(5);
    expect(bloc.tauxCouvertureFiches).toBeCloseTo(2 / 7, 6);
    expect(bloc.nationalites.map((n) => n.nationalite)).toEqual(["FRANCE", "—"]);
    expect(bloc.sinistresCoutEstime).toBe(21_000);
    expect(bloc.sinistresIndemnises).toBe(5_000);
    expect(bloc.etatsTotal).toBe(1);
    expect(bloc.etatsManquants).toBe(1);
    expect(bloc.etatsDegrades).toBe(1);
    expect(bloc.coutRemplacementCentimes).toBe(1_500);
    expect(bloc.consommablesCount).toBe(3);
    expect(bloc.stocksRuptures).toBe(1);
    expect(bloc.stocksBas).toBe(1);
    expect(bloc.entretienCout).toBe(4_500);
    expect(bloc.objetsCount).toBe(3);
    expect(bloc.objetsTraites).toBe(2);
    expect(bloc.objetsFrais).toBe(600);
    expect(bloc.taxeSejourCollectee).toBe(1_500);
    expect(bloc.menagesArriveesResume.total).toBe(5);
    expect(bloc.accesSerrureResume.total).toBe(5);
    expect(bloc.missionsResume.total).toBe(4);
  });

  it("calcule le bloc exploitation sans aucune donnée", () => {
    const bloc = calculerBlocExploitation(entreeVide);
    expect(bloc.ticketsOuverts).toEqual([]);
    expect(bloc.mttrJours).toBeNull();
    expect(bloc.messagesNonLus).toBe(0);
    expect(bloc.tauxReponseMessages).toBeNull();
    expect(bloc.delaiMoyenReponseMinutes).toBeNull();
    expect(bloc.tauxCouvertureFiches).toBeNull();
    expect(bloc.nationalites).toEqual([]);
    expect(bloc.menagesDetail).toEqual([]);
  });
});
describe("fiscalité, qualité et KPI", () => {
  it("calcule la taxe de séjour attendue", () => {
    const ids = new Set(["L1"]);
    const montant = calculerTaxeSejourAttendue(
      [
        resa({ id: "tq1", debut: "2027-01-02", fin: "2027-01-05", voyageurs: 2 }),
        resa({ id: "tq2", debut: "2027-01-04", fin: "2027-01-06", voyageurs: null }),
        resa({ id: "tq3", logementId: "L9", debut: "2027-01-02", fin: "2027-01-04" }),
        resa({ id: "tq4", statut: "annulee", debut: "2027-01-02", fin: "2027-01-04" }),
        resa({ id: "tq5", debut: "2026-12-28", fin: "2027-01-02" }),
        resa({ id: "tq6", debut: "2027-01-10", fin: "2027-01-12" }),
      ],
      ids,
      PERIODE,
      { taxeSejourNuitPersonneCentimes: 100, taxeSejourPlafondCentimes: 300 },
    );
    expect(montant).toBe(800);
    expect(
      calculerTaxeSejourAttendue([], ids, PERIODE, {
        taxeSejourNuitPersonneCentimes: 0,
        taxeSejourPlafondCentimes: null,
      }),
    ).toBeNull();
  });

  const logementsQualite = [
    { id: "L1", nom: "Villa A", publication: "publiee", statut: "actif" },
    { id: "L2", nom: "Villa B", publication: "brouillon", statut: "actif" },
  ];
  const conformiteComplete = {
    logementId: "L1",
    mentions: {
      surface: true,
      pieces: true,
      dpe: true,
      ges: true,
      classement: true,
      taxe_sejour: true,
      assurance: true,
      enregistrement: true,
      charges: true,
    },
    dpeClasse: "B",
    gesClasse: "C",
    classement: "3_etoiles",
    numeroEnregistrement: "06088202600012",
    numeroCerfa: null,
  };

  it("calcule le bloc qualité complet", () => {
    const bloc = calculerBlocQualite(
      logementsQualite,
      [conformiteComplete, { ...conformiteComplete, logementId: "L9" }] as unknown as Parameters<typeof calculerBlocQualite>[1],
      [
        {
          logementId: "L1",
          notes: { accueil: 5, proprete: 4, equipement: 3, literie: 5, communication: 4 },
          createdAt: new Date("2027-01-10T10:00:00Z"),
        },
        {
          logementId: "L9",
          notes: { accueil: 1, proprete: 1, equipement: 1, literie: 1, communication: 1 },
          createdAt: new Date("2027-01-10T10:00:00Z"),
        },
      ] as unknown as Parameters<typeof calculerBlocQualite>[2],
      {
        dpoContact: "dpo@lcd.fr",
        hebergement: "France",
        entrees: {
          reservations: { actif: true, dureeMois: 36, notes: "ok" },
        },
      } as unknown as Parameters<typeof calculerBlocQualite>[3],
      [
        { famille: "rgpd", nombre: 3 },
        { famille: "securite", nombre: 5 },
      ],
      "2027-01-05",
      new Set(["L1", "L2"]),
    );
    expect(bloc.qualiteAnnonces.totalLogements).toBe(2);
    expect(bloc.qualiteAnnonces.publies).toBe(1);
    expect(bloc.qualiteAnnonces.complets).toBe(1);
    expect(bloc.qualiteAnnonces.scoreMoyen).toBe(50);
    expect(bloc.qualiteAnnonces.lignes.find((ligne) => ligne.id === "L1")!.enregistrement).toBe(true);
    expect(bloc.questionnairesCount).toBe(1);
    expect(bloc.questionnaireMoyenne).toBeCloseTo(4.2, 6);
    expect(bloc.questionnaireCriteres.accueil).toBe(5);
    expect(bloc.questionnaireSerie.at(-1)!.reponses).toBe(1);
    expect(bloc.rgpdResume.complet).toBe(true);
    expect(bloc.auditTotal).toBe(8);
    expect(bloc.auditRgpd).toBe(3);
    expect(bloc.auditTop).toHaveLength(2);
  });

  it("calcule le bloc qualité sans registre ni questionnaire", () => {
    const bloc = calculerBlocQualite(
      [],
      [],
      [],
      null,
      [],
      "2027-01-05",
      new Set<string>(),
    );
    expect(bloc.qualiteAnnonces.totalLogements).toBe(0);
    expect(bloc.qualiteAnnonces.scoreMoyen).toBeNull();
    expect(bloc.questionnairesCount).toBe(0);
    expect(bloc.questionnaireMoyenne).toBeNull();
    expect(bloc.rgpdResume.actifs).toBeGreaterThan(0);
    expect(bloc.auditRgpd).toBe(0);
    expect(bloc.auditTop).toEqual([]);
  });

  it("calcule les indicateurs KPI avec période en cours", () => {
    const reservationsStats = [
      versReservationStat(resa({ id: "kpi-1", montantCentimes: 30_000 }), jourParis),
    ];
    const reservationsSerie = [
      resa({ id: "kpi-1", montantCentimes: 30_000, voyageurs: 2 }),
      resa({ id: "kpi-2", debut: "2026-12-20", fin: "2026-12-22" }),
      resa({ id: "kpi-3", debut: "2027-02-01", fin: "2027-02-03" }),
    ];
    const kpi = calculerIndicateursKpi(
      PERIODE,
      { debut: "2026-12-25", fin: "2027-01-01" },
      2,
      reservationsStats,
      [],
      reservationsSerie,
      1_000,
      "2027-01-04",
    );
    expect(kpi.indicateursADate).not.toBeNull();
    expect(kpi.indicateursPrecedents.caCentimes).toBe(0);
    expect(kpi.panierVoyageurCentimes).toBe(15_000);
    expect(kpi.trevparCentimes).not.toBeNull();
    const avant = calculerIndicateursKpi(
      PERIODE,
      { debut: "2026-12-25", fin: "2027-01-01" },
      2,
      reservationsStats,
      [],
      reservationsSerie,
      1_000,
      "2026-12-20",
    );
    expect(avant.indicateursADate).toBeNull();
    const apres = calculerIndicateursKpi(
      PERIODE,
      { debut: "2026-12-25", fin: "2027-01-01" },
      2,
      reservationsStats,
      [],
      reservationsSerie,
      1_000,
      "2027-02-01",
    );
    expect(apres.indicateursADate).toBeNull();
    const sansCapacite = calculerIndicateursKpi(
      PERIODE,
      { debut: "2026-12-25", fin: "2027-01-01" },
      0,
      [],
      [],
      reservationsSerie,
      0,
      "2027-01-04",
    );
    expect(sansCapacite.trevparCentimes).toBeNull();
  });

  it("filtre les réservations du pickup", () => {
    const ids = new Set(["L1", "L2"]);
    const resultat = filtrerReservationsPickup(
      [
        resa({ id: "p1", debut: "2027-01-04" }),
        resa({ id: "p2", debut: "2027-01-02" }),
        resa({ id: "p3", statut: "annulee", debut: "2027-01-05" }),
        resa({ id: "p4", logementId: "L9", debut: "2027-01-05" }),
        resa({ id: "p5", logementId: "L2", debut: "2027-01-06" }),
      ],
      ids,
      "2027-01-04",
    );
    expect(resultat.map((reservation) => reservation.id)).toEqual(["p1", "p5"]);
  });
});
