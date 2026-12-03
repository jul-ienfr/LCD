import { describe, expect, it } from "vitest";
import { libelleCompte, libelleJournal } from "@/domain/fec";

/**
 * FEC — branches de bord (couverture 100 %).
 */
describe("fec : bords", () => {
  it("retombe sur le code brut pour un journal ou un compte inconnu", () => {
    expect(libelleJournal("XXXX")).toBe("XXXX");
    expect(libelleCompte("999999")).toBe("999999");
  });

  it("rend les libellés connus", () => {
    expect(libelleJournal("VTES")).toBe("Journal des ventes");
    expect(libelleCompte("411000")).toBe("Clients");
  });
});