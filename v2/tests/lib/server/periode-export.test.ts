import { describe, expect, it } from "vitest";
import { periodeExportDepuisUrl } from "@/lib/server/periode-export";

describe("periodeExportDepuisUrl", () => {
  it("lit un mois historique", () => {
    const periode = periodeExportDepuisUrl(
      new URL("https://lcd.test/api/exports/reservations?mois=2026-02"),
    );

    expect(periode).toEqual({
      debut: "2026-02-01",
      finIncluse: "2026-02-28",
      finExclue: "2026-03-01",
      libelle: "2026-02",
    });
  });

  it("lit une période personnalisée, fin incluse", () => {
    const periode = periodeExportDepuisUrl(
      new URL(
        "https://lcd.test/api/exports/reservations?debut=2026-01-15&fin=2026-03-31",
      ),
    );

    expect(periode).toEqual({
      debut: "2026-01-15",
      finIncluse: "2026-03-31",
      finExclue: "2026-04-01",
      libelle: "2026-01-15_2026-03-31",
    });
  });

  it("ignore une période inversée et retombe sur le mois", () => {
    const periode = periodeExportDepuisUrl(
      new URL(
        "https://lcd.test/api/exports/reservations?debut=2026-03-31&fin=2026-01-15&mois=2026-02",
      ),
    );

    expect(periode.libelle).toBe("2026-02");
    expect(periode.debut).toBe("2026-02-01");
  });
});
