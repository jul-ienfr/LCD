import { describe, expect, it } from "vitest";
import { datesMandatValides, notesMandatValides } from "@/domain/mandat";

/**
 * Mandat — branches de bord (couverture 100 %).
 */
describe("mandat : bords", () => {
  it("accepte une date de fin absente et refuse une fin invalide", () => {
    expect(datesMandatValides("2026-01-01", null)).toBe(true);
    expect(datesMandatValides(null, "2026-13-01")).toBe(false);
    expect(datesMandatValides("2026-01-01", "2026-12-31")).toBe(true);
  });

  it("accepte des notes absentes", () => {
    expect(notesMandatValides(null)).toBe(true);
    expect(notesMandatValides(undefined)).toBe(true);
  });
});
