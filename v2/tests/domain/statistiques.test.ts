import { describe, expect, it } from "vitest";
import {
  bornesPeriode,
  calculerIndicateurs,
  calculerLignePnl,
  comparerValeurs,
  compterParTranche,
  decalerPeriode,
  montantProratise,
  nuitsBloqueesUniques,
  nuitsDansPeriode,
  occupationParJour,
  occupationParJourSemaine,
  panierMoyenParVoyageur,
  periodeComparaison,
  resumerDelaisSejours,
  periodeNMoins1,
  periodePrecedente,
  resumeBlocages,
  serieIndicateurs,
  seuilRentabilite,
  statutCompteDansStatistiques,
  typePeriodeValide,
} from "@/domain/statistiques";

describe("statistiques — découpage des nuits", () => {
  it("découpe un séjour à cheval sur deux mois", () => {
    // 28, 29, 30 et 31 janvier ; 1er et 2 février (départ exclus).
    expect(
      nuitsDansPeriode("2026-01-28", "2026-02-03", "2026-01-01", "2026-02-01"),
    ).toBe(4);
    expect(
      nuitsDansPeriode(
        "2026-01-28",
        "2026-02-03",
        "2026-02-01",
        "2026-03-01",
      ),
    ).toBe(2);
  });

  it("ignore un séjour hors période et une période vide", () => {
    expect(
      nuitsDansPeriode("2026-01-28", "2026-02-03", "2026-03-01", "2026-04-01"),
    ).toBe(0);
    expect(
      nuitsDansPeriode("2026-01-01", "2026-01-01", "2026-01-01", "2026-02-01"),
    ).toBe(0);
  });

  it("proratise le montant au nombre de nuits dans la période", () => {
    const montant = 70_000;
    const janvier = montantProratise(
      montant,
      "2026-01-28",
      "2026-02-03",
      "2026-01-01",
      "2026-02-01",
    );
    const fevrier = montantProratise(
      montant,
      "2026-01-28",
      "2026-02-03",
      "2026-02-01",
      "2026-03-01",
    );
    expect(janvier).toBe(Math.round((montant * 4) / 6));
    expect(fevrier).toBe(Math.round((montant * 2) / 6));
    expect(janvier + fevrier).toBe(montant);
  });

  it("ne proratise pas un montant pour un séjour sans nuit", () => {
    expect(
      montantProratise(
        10_000,
        "2026-01-05",
        "2026-01-05",
        "2026-01-01",
        "2026-02-01",
      ),
    ).toBe(0);
  });
});

describe("statistiques — nuits bloquées", () => {
  it("fusionne les blocages qui se chevauchent sur un même logement", () => {
    expect(
      nuitsBloqueesUniques(
        [
          { logementId: "log-1", debut: "2026-01-05", fin: "2026-01-10" },
          { logementId: "log-1", debut: "2026-01-08", fin: "2026-01-12" },
        ],
        "2026-01-01",
        "2026-02-01",
      ),
    ).toBe(7); // 5 → 12, et non 5 + 4
  });

  it("additionne des logements différents", () => {
    expect(
      nuitsBloqueesUniques(
        [
          { logementId: "log-1", debut: "2026-01-05", fin: "2026-01-10" },
          { logementId: "log-2", debut: "2026-01-01", fin: "2026-01-03" },
        ],
        "2026-01-01",
        "2026-02-01",
      ),
    ).toBe(7);
  });

  it("borne un blocage qui déborde de la période", () => {
    expect(
      nuitsBloqueesUniques(
        [{ logementId: "log-1", debut: "2025-12-28", fin: "2026-01-05" }],
        "2026-01-01",
        "2026-02-01",
      ),
    ).toBe(4);
  });

  it("ignore un blocage entièrement hors période", () => {
    expect(
      nuitsBloqueesUniques(
        [{ logementId: "log-1", debut: "2026-02-01", fin: "2026-02-05" }],
        "2026-01-01",
        "2026-02-01",
      ),
    ).toBe(0);
  });
});

describe("statistiques — indicateurs", () => {
  const base = {
    periode: { debut: "2026-01-01", fin: "2026-02-01" },
    logementsActifs: 2,
    reservations: [
      {
        logementId: "log-1",
        debut: "2026-01-05",
        fin: "2026-01-15",
        statut: "confirmee",
        montantCentimes: 100_000,
        createdAtJour: "2026-01-01",
      },
      {
        logementId: "log-2",
        debut: "2026-01-20",
        fin: "2026-01-25",
        statut: "en_sejour",
        montantCentimes: 50_000,
        createdAtJour: "2026-01-10",
      },
      {
        logementId: "log-1",
        debut: "2026-01-10",
        fin: "2026-01-12",
        statut: "annulee",
        montantCentimes: 30_000,
      },
      {
        logementId: "log-1",
        debut: "2026-01-10",
        fin: "2026-01-12",
        statut: "brouillon",
        montantCentimes: 30_000,
      },
    ],
    blocages: [
      { logementId: "log-1", debut: "2026-01-01", fin: "2026-01-04" },
    ],
  };

  it("calcule occupation, ADR, RevPAR et les indicateurs de séjour", () => {
    const indicateurs = calculerIndicateurs(base);

    expect(indicateurs.nuitsVendues).toBe(15);
    expect(indicateurs.nuitsBloquees).toBe(3);
    expect(indicateurs.nuitsDisponibles).toBe(62 - 3);
    expect(indicateurs.caCentimes).toBe(150_000);
    expect(indicateurs.tauxOccupation).toBeCloseTo(15 / 59, 6);
    expect(indicateurs.adrCentimes).toBe(10_000);
    expect(indicateurs.revparCentimes).toBe(Math.round(150_000 / 59));
    expect(indicateurs.sejours).toBe(2);
    expect(indicateurs.panierMoyenCentimes).toBe(75_000);
    expect(indicateurs.dureeMoyenneNuits).toBe(7.5);
    expect(indicateurs.annulations).toBe(1);
    expect(indicateurs.tauxAnnulation).toBeCloseTo(1 / 3, 6);
    expect(indicateurs.leadTimeMoyenJours).toBe(7);
  });

  it("retourne des taux nuls sans capacité, jamais zéro", () => {
    const indicateurs = calculerIndicateurs({
      periode: base.periode,
      logementsActifs: 0,
      reservations: [],
    });

    expect(indicateurs.tauxOccupation).toBeNull();
    expect(indicateurs.adrCentimes).toBeNull();
    expect(indicateurs.revparCentimes).toBeNull();
    expect(indicateurs.panierMoyenCentimes).toBeNull();
    expect(indicateurs.tauxAnnulation).toBeNull();
    expect(indicateurs.leadTimeMoyenJours).toBeNull();
  });

  it("affiche un dépassement d'occupation au lieu de le plafonner", () => {
    const indicateurs = calculerIndicateurs({
      periode: base.periode,
      logementsActifs: 1,
      reservations: [
        {
          logementId: "log-1",
          debut: "2026-01-01",
          fin: "2026-01-21",
          statut: "confirmee",
          montantCentimes: 100_000,
        },
        {
          logementId: "log-1",
          debut: "2026-01-11",
          fin: "2026-02-01",
          statut: "confirmee",
          montantCentimes: 100_000,
        },
      ],
    });

    expect(indicateurs.nuitsVendues).toBe(41);
    expect(indicateurs.tauxOccupation).toBeGreaterThan(1);
  });

  it("ne compte pas un séjour commencé avant la période comme un séjour", () => {
    const indicateurs = calculerIndicateurs({
      periode: base.periode,
      logementsActifs: 1,
      reservations: [
        {
          logementId: "log-1",
          debut: "2025-12-28",
          fin: "2026-01-03",
          statut: "confirmee",
          montantCentimes: 60_000,
        },
      ],
    });

    expect(indicateurs.nuitsVendues).toBe(2);
    expect(indicateurs.caCentimes).toBe(20_000);
    expect(indicateurs.sejours).toBe(0);
  });

  it("rejette une période inversée", () => {
    expect(() =>
      calculerIndicateurs({
        periode: { debut: "2026-02-01", fin: "2026-01-01" },
        logementsActifs: 1,
        reservations: [],
      }),
    ).toThrow("Période invalide");
  });

  it("reconnaît les statuts qui comptent", () => {
    expect(statutCompteDansStatistiques("confirmee")).toBe(true);
    expect(statutCompteDansStatistiques("terminee")).toBe(true);
    expect(statutCompteDansStatistiques("brouillon")).toBe(false);
    expect(statutCompteDansStatistiques("annulee")).toBe(false);
  });
});

describe("statistiques — comparaisons", () => {
  it("calcule l'écart absolu et relatif", () => {
    expect(comparerValeurs(150, 100)).toEqual({
      valeur: 150,
      precedent: 100,
      ecart: 50,
      ecartPourcent: 0.5,
    });
  });

  it("laisse l'écart relatif nul si la référence est zéro", () => {
    expect(comparerValeurs(50, 0)).toEqual({
      valeur: 50,
      precedent: 0,
      ecart: 50,
      ecartPourcent: null,
    });
  });

  it("ne fabrique pas d'écart sans valeur", () => {
    expect(comparerValeurs(null, 10)).toEqual({
      valeur: null,
      precedent: 10,
      ecart: null,
      ecartPourcent: null,
    });
  });
});

describe("statistiques — périodes", () => {
  it("calcule les bornes d'un mois", () => {
    expect(bornesPeriode({ type: "mois", ancre: "2026-02" })).toEqual({
      debut: "2026-02-01",
      fin: "2026-03-01",
    });
  });

  it("calcule les bornes d'un trimestre civil", () => {
    expect(bornesPeriode({ type: "trimestre", ancre: "2026-02" })).toEqual({
      debut: "2026-01-01",
      fin: "2026-04-01",
    });
    expect(bornesPeriode({ type: "trimestre", ancre: "2026-11" })).toEqual({
      debut: "2026-10-01",
      fin: "2027-01-01",
    });
  });

  it("calcule les bornes d'une année", () => {
    expect(bornesPeriode({ type: "annee", ancre: "2026" })).toEqual({
      debut: "2026-01-01",
      fin: "2027-01-01",
    });
    expect(bornesPeriode({ type: "annee", ancre: "2026-07" })).toEqual({
      debut: "2026-01-01",
      fin: "2027-01-01",
    });
  });

  it("calcule les bornes d'une période personnalisée, fin incluse", () => {
    expect(
      bornesPeriode({
        type: "personnalisee",
        debut: "2026-01-15",
        fin: "2026-02-10",
      }),
    ).toEqual({ debut: "2026-01-15", fin: "2026-02-11" });
  });

  it("refuse une période personnalisée inversée", () => {
    expect(() =>
      bornesPeriode({
        type: "personnalisee",
        debut: "2026-02-10",
        fin: "2026-01-15",
      }),
    ).toThrow("Période personnalisée invalide");
  });

  it("refuse une date inexistante", () => {
    expect(() =>
      bornesPeriode({
        type: "personnalisee",
        debut: "2026-02-31",
        fin: "2026-03-05",
      }),
    ).toThrow("Période personnalisée invalide");
  });

  it("calcule la période précédente de même type", () => {
    expect(periodePrecedente({ type: "mois", ancre: "2026-01" })).toEqual({
      debut: "2025-12-01",
      fin: "2026-01-01",
    });
    expect(periodePrecedente({ type: "trimestre", ancre: "2026-01" })).toEqual({
      debut: "2025-10-01",
      fin: "2026-01-01",
    });
    expect(periodePrecedente({ type: "annee", ancre: "2026" })).toEqual({
      debut: "2025-01-01",
      fin: "2026-01-01",
    });
  });

  it("décale une période sans changer son type", () => {
    expect(decalerPeriode({ type: "mois", ancre: "2026-01" }, 1)).toEqual({
      type: "mois",
      ancre: "2026-02",
    });
    expect(decalerPeriode({ type: "trimestre", ancre: "2026-01" }, -1)).toEqual({
      type: "trimestre",
      ancre: "2025-10",
    });
    expect(decalerPeriode({ type: "annee", ancre: "2026" }, 1)).toEqual({
      type: "annee",
      ancre: "2027",
    });
  });

  it("calcule la même période un an plus tôt", () => {
    expect(periodeNMoins1({ type: "mois", ancre: "2026-01" })).toEqual({
      debut: "2025-01-01",
      fin: "2025-02-01",
    });
    expect(periodeNMoins1({ type: "trimestre", ancre: "2026-04" })).toEqual({
      debut: "2025-04-01",
      fin: "2025-07-01",
    });
    expect(periodeNMoins1({ type: "annee", ancre: "2026" })).toEqual({
      debut: "2025-01-01",
      fin: "2026-01-01",
    });
    expect(
      periodeNMoins1({
        type: "personnalisee",
        debut: "2026-01-15",
        fin: "2026-03-31",
      }),
    ).toEqual({ debut: "2025-01-15", fin: "2025-04-01" });
  });

  it("ramène le 29 février au 28 pour une année non bissextile", () => {
    expect(
      periodeNMoins1({
        type: "personnalisee",
        debut: "2024-02-29",
        fin: "2024-03-01",
      }),
    ).toEqual({ debut: "2023-02-28", fin: "2023-03-02" });
  });

  it("choisit la période de comparaison demandée", () => {
    expect(
      periodeComparaison({ type: "mois", ancre: "2026-01" }, "n-1"),
    ).toEqual({ debut: "2025-01-01", fin: "2025-02-01" });
    expect(
      periodeComparaison({ type: "mois", ancre: "2026-01" }, "precedente"),
    ).toEqual({ debut: "2025-12-01", fin: "2026-01-01" });
  });
});

describe("statistiques — séries", () => {
  it("découpe une série mensuelle et proratise chaque mois", () => {
    const serie = serieIndicateurs({
      debut: "2026-01-01",
      fin: "2026-03-01",
      granularite: "mois",
      logementsActifs: 1,
      reservations: [
        {
          logementId: "log-1",
          debut: "2026-01-30",
          fin: "2026-02-03",
          statut: "confirmee",
          montantCentimes: 40_000,
        },
      ],
    });

    expect(serie).toHaveLength(2);
    expect(serie[0]!.cle).toBe("2026-01");
    expect(serie[0]!.indicateurs.nuitsVendues).toBe(2);
    expect(serie[0]!.indicateurs.caCentimes).toBe(20_000);
    expect(serie[0]!.indicateurs.sejours).toBe(1);
    expect(serie[1]!.cle).toBe("2026-02");
    expect(serie[1]!.indicateurs.nuitsVendues).toBe(2);
    expect(serie[1]!.indicateurs.caCentimes).toBe(20_000);
    expect(serie[1]!.indicateurs.sejours).toBe(0);
  });

  it("découpe une série journalière", () => {
    const serie = serieIndicateurs({
      debut: "2026-01-01",
      fin: "2026-01-04",
      granularite: "jour",
      logementsActifs: 1,
      reservations: [
        {
          logementId: "log-1",
          debut: "2026-01-01",
          fin: "2026-01-04",
          statut: "confirmee",
          montantCentimes: 30_000,
        },
      ],
    });

    expect(serie.map((point) => point.cle)).toEqual([
      "2026-01-01",
      "2026-01-02",
      "2026-01-03",
    ]);
    expect(serie.every((point) => point.indicateurs.nuitsVendues === 1)).toBe(
      true,
    );
    expect(
      serie.reduce((total, point) => total + point.indicateurs.caCentimes, 0),
    ).toBe(30_000);
  });

  it("expose l'occupation jour par jour", () => {
    const jours = occupationParJour({
      debut: "2026-01-01",
      fin: "2026-01-03",
      logementsActifs: 1,
      reservations: [
        {
          logementId: "log-1",
          debut: "2026-01-01",
          fin: "2026-01-02",
          statut: "confirmee",
          montantCentimes: 10_000,
        },
      ],
    });

    expect(jours).toHaveLength(2);
    expect(jours[0]).toEqual({
      date: "2026-01-01",
      nuitsVendues: 1,
      nuitsDisponibles: 1,
      tauxOccupation: 1,
    });
    expect(jours[1]!.tauxOccupation).toBe(0);
  });
});

describe("statistiques — jour de semaine", () => {
  it("agrège l'occupation par jour de semaine, lundi = 0", () => {
    const jours = occupationParJourSemaine([
      { date: "2026-01-05", nuitsVendues: 1, nuitsDisponibles: 2, tauxOccupation: 0.5 },
      { date: "2026-01-06", nuitsVendues: 1, nuitsDisponibles: 1, tauxOccupation: 1 },
      { date: "2026-01-12", nuitsVendues: 1, nuitsDisponibles: 1, tauxOccupation: 1 },
    ]);
    expect(jours[0]).toEqual({
      jour: 0,
      nuitsVendues: 2,
      nuitsDisponibles: 3,
      tauxOccupation: 2 / 3,
    });
    expect(jours[1]!.nuitsVendues).toBe(1);
    expect(jours[2]!.tauxOccupation).toBeNull();
  });
});

describe("statistiques — tranches", () => {
  it("compte les valeurs par tranche", () => {
    expect(compterParTranche([1, 2, 3, 7, 14, 30, 45], [1, 3, 7, 14, 30])).toEqual([
      { libelle: "1–2", nombre: 2 },
      { libelle: "3–6", nombre: 1 },
      { libelle: "7–13", nombre: 1 },
      { libelle: "14–29", nombre: 1 },
      { libelle: "30+", nombre: 2 },
    ]);
  });

  it("ignore les valeurs sous la première borne", () => {
    expect(compterParTranche([0, 1, 5], [1, 5])).toEqual([
      { libelle: "1–4", nombre: 1 },
      { libelle: "5+", nombre: 1 },
    ]);
  });
});

describe("statistiques — résultat par logement", () => {
  it("calcule le CA total, le net et le coût par nuit", () => {
    expect(
      calculerLignePnl({
        caHebergementCentimes: 100_000,
        extrasCentimes: 10_000,
        commissionCentimes: 20_000,
        chargesCentimes: 5_000,
        coutMenageCentimes: 8_000,
        depensesCentimes: 2_000,
        nuitsVendues: 10,
      }),
    ).toEqual({
      caTotalCentimes: 110_000,
      netCentimes: 75_000,
      coutParNuitCentimes: 1_000,
    });
  });

  it("accepte un net négatif et ne divise pas par zéro", () => {
    expect(
      calculerLignePnl({
        caHebergementCentimes: 0,
        extrasCentimes: 0,
        commissionCentimes: 0,
        chargesCentimes: 50_000,
        coutMenageCentimes: 10_000,
        depensesCentimes: 0,
        nuitsVendues: 0,
      }),
    ).toEqual({
      caTotalCentimes: 0,
      netCentimes: -60_000,
      coutParNuitCentimes: null,
    });
  });

  it("déduit la commission et les frais du canal", () => {
    expect(
      calculerLignePnl({
        caHebergementCentimes: 100_000,
        extrasCentimes: 0,
        commissionCentimes: 0,
        commissionCanalCentimes: 15_000,
        fraisCanalCentimes: 2_000,
        chargesCentimes: 0,
        coutMenageCentimes: 0,
        depensesCentimes: 0,
        nuitsVendues: 5,
      }).netCentimes,
    ).toBe(83_000);
  });

  it("déduit l’entretien et les sinistres du net et du coût par nuit", () => {
    expect(
      calculerLignePnl({
        caHebergementCentimes: 100_000,
        extrasCentimes: 0,
        commissionCentimes: 0,
        chargesCentimes: 0,
        coutMenageCentimes: 8_000,
        depensesCentimes: 2_000,
        coutEntretienCentimes: 5_000,
        coutSinistresCentimes: 15_000,
        nuitsVendues: 10,
      }),
    ).toEqual({
      caTotalCentimes: 100_000,
      netCentimes: 70_000,
      coutParNuitCentimes: 3_000,
    });
  });
});

describe("statistiques — seuil de rentabilité", () => {
  it("donne le nombre de nuits et le taux à couvrir", () => {
    expect(
      seuilRentabilite({
        chargesFixesCentimes: 60_000,
        caParNuitCentimes: 10_000,
        coutVariableParNuitCentimes: 4_000,
        nuitsDisponibles: 30,
      }),
    ).toEqual({ nuitsNecessaires: 10, tauxOccupation: 10 / 30 });
  });

  it("renvoie null si la marge par nuit ne couvre aucun coût fixe", () => {
    expect(
      seuilRentabilite({
        chargesFixesCentimes: 60_000,
        caParNuitCentimes: 3_000,
        coutVariableParNuitCentimes: 4_000,
        nuitsDisponibles: 30,
      }),
    ).toBeNull();
    expect(
      seuilRentabilite({
        chargesFixesCentimes: 60_000,
        caParNuitCentimes: null,
        coutVariableParNuitCentimes: null,
        nuitsDisponibles: 30,
      }),
    ).toBeNull();
    expect(
      seuilRentabilite({
        chargesFixesCentimes: 60_000,
        caParNuitCentimes: 10_000,
        coutVariableParNuitCentimes: 0,
        nuitsDisponibles: 0,
      }),
    ).toBeNull();
  });
});

describe("statistiques — blocages", () => {
  it("compte les nuits uniques et regroupe par motif", () => {
    const resume = resumeBlocages(
      [
        {
          debut: "2026-01-28",
          fin: "2026-02-03",
          source: "manuel",
          motif: "Travaux",
        },
        {
          debut: "2026-02-01",
          fin: "2026-02-02",
          source: "manuel",
          motif: "Travaux",
        },
        {
          debut: "2026-01-10",
          fin: "2026-01-12",
          source: "import-ics",
          motif: null,
        },
        {
          debut: "2025-12-01",
          fin: "2025-12-05",
          source: "manuel",
          motif: "Hors période",
        },
      ],
      "2026-01-01",
      "2026-02-01",
      62,
    );

    // Janvier seulement : 28, 29, 30, 31 (Travaux) + 10, 11 (OTA).
    expect(resume.nuitsBloquees).toBe(6);
    expect(resume.tauxBlocage).toBeCloseTo(6 / 62);
    // Le second blocage « Travaux » est entièrement hors période : il n'est
    // ni compté en nombre ni en nuits, et ne crée pas de ligne à zéro.
    expect(resume.motifs).toEqual([
      { motif: "Travaux", nuits: 4, nombre: 1 },
      { motif: "ota", nuits: 2, nombre: 1 },
    ]);
  });

  it("tolère une période sans blocage", () => {
    const resume = resumeBlocages([], "2026-01-01", "2026-02-01", 62);
    expect(resume.nuitsBloquees).toBe(0);
    expect(resume.tauxBlocage).toBe(0);
    expect(resume.motifs).toEqual([]);
  });
});

describe("statistiques — périodes et entrées invalides", () => {
  it("reconnaît les types de période", () => {
    expect(typePeriodeValide("mois")).toBe(true);
    expect(typePeriodeValide("personnalisee")).toBe(true);
    expect(typePeriodeValide("semaine")).toBe(false);
  });

  it("refuse une ancre de mois ou d'année invalide", () => {
    expect(() => bornesPeriode({ type: "mois", ancre: "2026-13" })).toThrow(
      "Mois d'ancrage invalide",
    );
    expect(() => bornesPeriode({ type: "mois" })).toThrow(
      "Mois d'ancrage invalide",
    );
    expect(() => bornesPeriode({ type: "annee", ancre: "abcd" })).toThrow(
      "Année d'ancrage invalide",
    );
    expect(() => bornesPeriode({ type: "inconnu" as never })).toThrow(
      "Type de période inconnu",
    );
  });

  it("calcule la période précédente personnalisée et laisse la période telle quelle", () => {
    expect(
      periodePrecedente({
        type: "personnalisee",
        debut: "2026-01-10",
        fin: "2026-01-19",
      }),
    ).toEqual({ debut: "2025-12-31", fin: "2026-01-10" });
    const demande = { type: "personnalisee" as const, debut: "2026-01-10", fin: "2026-01-19" };
    expect(decalerPeriode(demande, 1)).toEqual(demande);
  });

  it("proratise à zéro hors période et sur un séjour vide", () => {
    expect(
      montantProratise(10_000, "2026-01-01", "2026-01-05", "2026-02-01", "2026-03-01"),
    ).toBe(0);
    expect(
      montantProratise(10_000, "2026-01-05", "2026-01-05", "2026-01-01", "2026-02-01"),
    ).toBe(0);
  });

  it("refuse un nombre de logements actifs négatif", () => {
    expect(() =>
      calculerIndicateurs({
        periode: { debut: "2026-01-01", fin: "2026-02-01" },
        logementsActifs: -1,
        reservations: [],
      }),
    ).toThrow("entier positif ou nul");
  });

  it("ignore un délai de réservation invalide ou négatif", () => {
    const base = {
      periode: { debut: "2026-01-01", fin: "2026-02-01" },
      logementsActifs: 1,
    };
    const invalide = calculerIndicateurs({
      ...base,
      reservations: [
        { logementId: "l1", debut: "2026-01-10", fin: "2026-01-12", statut: "confirmee", montantCentimes: 10_000, createdAtJour: "pas-une-date" },
      ],
    });
    expect(invalide.leadTimeMoyenJours).toBeNull();

    const negatif = calculerIndicateurs({
      ...base,
      reservations: [
        { logementId: "l1", debut: "2026-01-10", fin: "2026-01-12", statut: "confirmee", montantCentimes: 10_000, createdAtJour: "2026-01-11" },
      ],
    });
    expect(negatif.leadTimeMoyenJours).toBeNull();
  });
});

describe("statistiques — périodes absentes et blocages", () => {
  it("refuse une année sans ancre et une période personnalisée sans bornes", () => {
    expect(() => bornesPeriode({ type: "annee" })).toThrow("Année d'ancrage");
    expect(() => bornesPeriode({ type: "personnalisee" })).toThrow(
      "Période personnalisée invalide",
    );
  });

  it("ignore une annulation antérieure à la période", () => {
    expect(() =>
      calculerIndicateurs({
        periode: { debut: "2026-01-10", fin: "2026-01-20" },
        logementsActifs: 1,
        reservations: [
          {
            logementId: "l1",
            debut: "2026-01-01",
            fin: "2026-01-15",
            statut: "annulee",
            montantCentimes: 10_000,
          },
        ],
      }),
    ).not.toThrow();
  });

  it("fusionne un blocage contenu dans un autre", () => {
    expect(
      nuitsBloqueesUniques(
        [
          { logementId: "l1", debut: "2026-01-01", fin: "2026-01-10" },
          { logementId: "l1", debut: "2026-01-02", fin: "2026-01-05" },
        ],
        "2026-01-01",
        "2026-02-01",
      ),
    ).toBe(9);
  });

  it("classe les motifs de blocage, y compris sans motif ni source", () => {
    const resume = resumeBlocages(
      [
        { debut: "2026-01-01", fin: "2026-01-03", source: "import-ics" },
        { debut: "2026-01-01", fin: "2026-01-03", motif: "Travaux", source: "manuel" },
        { debut: "2026-01-04", fin: "2026-01-05", source: "manuel" },
        { debut: "2026-02-01", fin: "2026-02-02", source: "manuel" },
      ],
      "2026-01-01",
      "2026-02-01",
      0,
    );
    expect(resume.motifs.map((m) => m.motif)).toEqual(
      expect.arrayContaining(["ota", "Travaux", "manuel"]),
    );
    expect(resume.tauxBlocage).toBeNull();
  });
});

describe("blocage sans motif ni source", () => {
  it("classe ce blocage sous autre", () => {
    const resume = resumeBlocages(
      [{ debut: "2026-01-02", fin: "2026-01-03" }],
      "2026-01-01",
      "2026-02-01",
      1,
    );
    expect(resume.motifs[0]?.motif).toBe("autre");
  });
});

describe("statistiques — panier par voyageur", () => {
  it("divise le CA des séjours comptés par le total de voyageurs", () => {
    expect(
      panierMoyenParVoyageur([
        { montantCentimes: 60_000, voyageurs: 2, statut: "confirmee" },
        { montantCentimes: 40_000, voyageurs: 3, statut: "terminee" },
        { montantCentimes: 90_000, voyageurs: 2, statut: "annulee" },
        { montantCentimes: 10_000, voyageurs: 0, statut: "confirmee" },
      ]),
    ).toBe(20_000);
  });

  it("renvoie null sans voyageur connu", () => {
    expect(panierMoyenParVoyageur([])).toBeNull();
    expect(
      panierMoyenParVoyageur([
        { montantCentimes: 10_000, voyageurs: 0, statut: "confirmee" },
      ]),
    ).toBeNull();
  });
});

describe("statistiques — délais de séjour", () => {
  it("compte last-minute (< 7 jours) et séjours courts (≤ 2 nuits)", () => {
    const resume = resumerDelaisSejours([
      // 3 jours avant l'arrivée, 2 nuits : last-minute et court.
      { debut: "2026-01-10", fin: "2026-01-12", statut: "confirmee", createdAtJour: "2026-01-07" },
      // 20 jours avant, 5 nuits : ni l'un ni l'autre.
      { debut: "2026-01-10", fin: "2026-01-15", statut: "confirmee", createdAtJour: "2025-12-21" },
      // Création inconnue : exclu du last-minute, compté dans les courts (1 nuit).
      { debut: "2026-01-20", fin: "2026-01-21", statut: "terminee", createdAtJour: null },
      // Annulée et brouillon : hors périmètre.
      { debut: "2026-01-10", fin: "2026-01-11", statut: "annulee", createdAtJour: "2026-01-09" },
      { debut: "2026-01-12", fin: "2026-01-13", statut: "brouillon", createdAtJour: "2026-01-11" },
    ]);
    expect(resume.total).toBe(3);
    expect(resume.lastMinute).toBe(1);
    expect(resume.partLastMinute).toBeCloseTo(1 / 2);
    expect(resume.sejoursCourts).toBe(2);
    expect(resume.partSejoursCourts).toBeCloseTo(2 / 3);
  });

  it("ne compte pas un délai de 7 jours exactement comme last-minute", () => {
    const resume = resumerDelaisSejours([
      { debut: "2026-01-10", fin: "2026-01-17", statut: "confirmee", createdAtJour: "2026-01-03" },
    ]);
    expect(resume.lastMinute).toBe(0);
    expect(resume.partLastMinute).toBe(0);
    expect(resume.partSejoursCourts).toBe(0);
  });

  it("renvoie des parts nulles sans séjour compté", () => {
    expect(resumerDelaisSejours([])).toEqual({
      total: 0,
      lastMinute: 0,
      partLastMinute: null,
      sejoursCourts: 0,
      partSejoursCourts: null,
    });
    expect(
      resumerDelaisSejours([
        { debut: "2026-01-10", fin: "2026-01-11", statut: "annulee", createdAtJour: "2026-01-09" },
      ]).partLastMinute,
    ).toBeNull();
  });

  it("ignore une date de création invalide ou postérieure à l'arrivée", () => {
    const resume = resumerDelaisSejours([
      { debut: "2026-01-10", fin: "2026-01-12", statut: "confirmee", createdAtJour: "inconnue" },
      { debut: "2026-01-10", fin: "2026-01-12", statut: "confirmee", createdAtJour: "2026-01-12" },
    ]);
    expect(resume.total).toBe(2);
    expect(resume.lastMinute).toBe(0);
    expect(resume.partLastMinute).toBeNull();
    expect(resume.sejoursCourts).toBe(2);
  });
});
