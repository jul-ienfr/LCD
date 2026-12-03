import { describe, expect, it } from "vitest";
import { referenceReservationFournisseur } from "@/application/use-cases/reference-fournisseur";

/**
 * Référence fournisseur — cas limites (couverture 100 %, FR-030) : références
 * courtes conservées telles quelles, références longues hachées.
 */

describe("referenceReservationFournisseur — cas limites", () => {
  it("conserve la référence brute quand elle tient en 64 caractères", () => {
    const ref = referenceReservationFournisseur("beds24", "ext-1");
    expect(ref).toBe("fournisseur:beds24:ext-1");
    expect(ref.length).toBeLessThanOrEqual(64);
  });

  it("hache l'identifiant externe quand la référence dépasse 64 caractères", () => {
    const long = "x".repeat(80);
    const ref = referenceReservationFournisseur("beds24", long);

    expect(ref).not.toContain(long);
    expect(ref).toMatch(/^fournisseur:beds24:[0-9a-f]{40}$/);
    expect(ref).toBe(referenceReservationFournisseur("beds24", long));
  });
});
