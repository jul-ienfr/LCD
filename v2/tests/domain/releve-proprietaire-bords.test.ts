import { describe, expect, it } from "vitest";
import {
  calculerAggregats,
  calculerLigneReleve,
  calculerMixCanal,
  periodeReleveValide,
} from "@/domain/releve-proprietaire";

describe("période de relevé — bords", () => {
  it("refuse une période inconnue", () => {
    expect(
      periodeReleveValide("2026-01", "2026-01", "annuel" as never),
    ).toBe(false);
  });

  it("refuse des mois de début ou de fin invalides", () => {
    expect(periodeReleveValide("2026-13", "2026-13", "mensuel")).toBe(false);
    expect(periodeReleveValide("2026-01", "2026-99", "mensuel")).toBe(false);
  });
});

describe("agrégats — bords", () => {
  it("borne le taux d'occupation à 1 et calcule ADR/RevPAR avec des réservations", () => {
    const agregats = calculerAggregats({
      logements: 1,
      moisDebut: "2026-03",
      moisFin: "2026-03",
      reservations: [{ nuits: 62, montantCentimes: 620_000 }],
    });
    expect(agregats.nuitsDisponibles).toBe(31);
    expect(agregats.tauxOccupation).toBe(1);
    expect(agregats.adrCentimes).toBe(10_000);
    expect(agregats.revparCentimes).toBe(20_000);
  });

  it("retourne 0 sans logement ni réservation", () => {
    const agregats = calculerAggregats({
      logements: 0,
      moisDebut: "2026-03",
      moisFin: "2026-03",
      reservations: [],
    });
    expect(agregats.tauxOccupation).toBe(0);
    expect(agregats.adrCentimes).toBe(0);
    expect(agregats.revparCentimes).toBe(0);
  });
});

describe("mix canal — bords", () => {
  it("retourne des parts nulles quand tout le CA est nul", () => {
    const mix = calculerMixCanal([
      { canal: "airbnb", montantCentimes: 0 },
      { canal: "airbnb", montantCentimes: -100 },
    ]);
    expect(mix).toEqual([
      { canal: "airbnb", reservations: 2, caCentimes: 0, partCa: 0 },
    ]);
  });

  it("trie par CA décroissant", () => {
    const mix = calculerMixCanal([
      { canal: "booking", montantCentimes: 10_000 },
      { canal: "airbnb", montantCentimes: 30_000 },
    ]);
    expect(mix.map((ligne) => ligne.canal)).toEqual(["airbnb", "booking"]);
    expect(mix[0]?.partCa).toBe(0.75);
  });
});

describe("calculerLigneReleve — dépenses négatives", () => {
  it("ramène une dépense négative à zéro", () => {
    const ligne = calculerLigneReleve({
      logementId: "log-1",
      logementNom: "Studio",
      moisDebut: "2026-03",
      moisFin: "2026-03",
      commissionBp: 0,
      chargesMensuellesCentimes: 0,
      depensesCentimes: -500,
      reservations: [],
    });
    expect(ligne.chargesCentimes).toBe(0);
  });
});
