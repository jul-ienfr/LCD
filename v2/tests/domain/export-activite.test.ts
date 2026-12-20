import { describe, expect, it } from "vitest";
import {
  COLONNES_ACTIVITE,
  construireLignesActivite,
} from "@/domain/export-activite";
import { calculerIndicateurs } from "@/domain/statistiques";

describe("export mensuel d'activité par logement (spec 011, FR-016, T042)", () => {
  const reservations = [
    // Séjour à cheval sur novembre/décembre : 2 nuits en décembre sur 4.
    { id: "r1", logementId: "log-a", debut: "2026-11-29", fin: "2026-12-03", statut: "confirmee", montantCentimes: 40_000 },
    { id: "r2", logementId: "log-a", debut: "2026-12-10", fin: "2026-12-13", statut: "payee", montantCentimes: 30_000 },
    { id: "r3", logementId: "log-a", debut: "2026-12-20", fin: "2026-12-22", statut: "annulee", montantCentimes: 50_000 },
    { id: "r4", logementId: "log-b", debut: "2026-12-05", fin: "2026-12-07", statut: "confirmee", montantCentimes: 20_000 },
    { id: "r5", logementId: "log-b", debut: "2026-12-08", fin: "2026-12-10", statut: "brouillon", montantCentimes: 20_000 },
  ];

  it("calcule nuitées et revenus de décembre par logement, comparés à la source", () => {
    const lignes = construireLignesActivite({
      debut: "2026-12-01",
      fin: "2027-01-01",
      // Ordre volontairement inverse du tri attendu par code.
      logements: [
        { id: "log-b", code: "gite-b", nom: "Gîte B", numeroEnregistrement: null },
        { id: "log-a", code: "gite-a", nom: "Gîte A", numeroEnregistrement: "06088202600012" },
      ],
      reservations,
    });

    const sourceA = calculerIndicateurs({
      periode: { debut: "2026-12-01", fin: "2027-01-01" },
      logementsActifs: 1,
      reservations: reservations.filter(
        (reservation) => reservation.logementId === "log-a",
      ),
    });
    const sourceB = calculerIndicateurs({
      periode: { debut: "2026-12-01", fin: "2027-01-01" },
      logementsActifs: 1,
      reservations: reservations.filter(
        (reservation) => reservation.logementId === "log-b",
      ),
    });

    expect(lignes.map((ligne) => ligne.code)).toEqual(["gite-a", "gite-b"]);
    expect(lignes[0]).toEqual({
      code: "gite-a",
      nom: "Gîte A",
      numeroEnregistrement: "06088202600012",
      nuitees: sourceA.nuitsVendues,
      revenusCentimes: sourceA.caCentimes,
    });
    expect(lignes[0]!.nuitees).toBe(5);
    expect(lignes[0]!.revenusCentimes).toBe(50_000);
    expect(lignes[1]).toEqual({
      code: "gite-b",
      nom: "Gîte B",
      numeroEnregistrement: null,
      nuitees: sourceB.nuitsVendues,
      revenusCentimes: sourceB.caCentimes,
    });
    expect(lignes[1]!.nuitees).toBe(2);
    expect(lignes[1]!.revenusCentimes).toBe(20_000);
    expect(COLONNES_ACTIVITE).toContain("numero_enregistrement");
    expect(COLONNES_ACTIVITE).toContain("nuitees");
    expect(COLONNES_ACTIVITE).toContain("revenus_eur");
  });
});
