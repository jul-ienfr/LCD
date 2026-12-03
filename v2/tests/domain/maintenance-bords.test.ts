import { describe, expect, it } from "vitest";
import { lireEtatMaintenance } from "@/domain/maintenance";

/**
 * Maintenance — branches de bord (couverture 100 %).
 */
describe("maintenance : bords", () => {
  it("retombe sur null pour un message, un horodatage ou un auteur non textuel", () => {
    const etat = lireEtatMaintenance(
      JSON.stringify({
        actif: true,
        message: 42,
        debutLe: 42,
        par: 42,
      }),
    );
    expect(etat.actif).toBe(true);
    expect(etat.message).toBeNull();
    expect(etat.debutLe).toBeNull();
    expect(etat.par).toBeNull();
  });

  it("conserve un état valide avec tous les champs textuels", () => {
    const etat = lireEtatMaintenance(
      JSON.stringify({
        actif: true,
        message: "Maintenance en cours",
        debutLe: "2026-12-01T10:00:00.000Z",
        par: "gerante@lcd.test",
      }),
    );
    expect(etat).toEqual({
      actif: true,
      message: "Maintenance en cours",
      debutLe: "2026-12-01T10:00:00.000Z",
      par: "gerante@lcd.test",
    });
  });
});
