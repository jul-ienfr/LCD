import { describe, expect, it } from "vitest";
import { emailValide, prospectValide } from "@/domain/prospect";

/**
 * Prospect — branches de bord (couverture 100 %).
 */
describe("prospect : bords", () => {
  it("accepte un email de format usuel", () => {
    expect(emailValide("jean.dupont@example.fr")).toBe(true);
    expect(emailValide("pas-un-email")).toBe(false);
  });

  it("refuse un téléphone trop long", () => {
    expect(
      prospectValide({ nom: "Valide", telephone: "0".repeat(41) }),
    ).toBe(false);
    expect(prospectValide({ nom: "Valide", telephone: "0612345678" })).toBe(
      true,
    );
  });

  it("refuse des notes trop longues mais accepte des notes normales", () => {
    expect(prospectValide({ nom: "Valide", notes: "a".repeat(2001) })).toBe(
      false,
    );
    expect(prospectValide({ nom: "Valide", notes: "Relance lundi" })).toBe(
      true,
    );
  });
});
