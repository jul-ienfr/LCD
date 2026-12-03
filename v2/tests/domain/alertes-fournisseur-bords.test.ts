import { describe, expect, it } from "vitest";
import type { LogementAvecFournisseur } from "@/application/ports/fournisseur-repository";
import { construireAlertesFournisseurs } from "@/domain/alertes-fournisseur";
import type { SanteSync } from "@/domain/sante-fournisseur";

function logement(
  id: string,
  sante: SanteSync | null,
  overrides: Partial<LogementAvecFournisseur> = {},
): LogementAvecFournisseur & { sante: SanteSync | null } {
  return {
    tenantId: "tenant-1",
    tenantNom: "Tenant",
    tenantSlug: "tenant",
    logementId: id,
    logementNom: `Logement ${id}`,
    logementCode: id,
    fournisseurCode: "beds24",
    externalPropertyId: `ext-${id}`,
    externalRoomTypeId: null,
    externalRatePlanId: null,
    actif: true,
    derniereSync: null,
    dernierStatut: null,
    dernierMessage: null,
    ...overrides,
    sante,
  };
}

describe("construireAlertesFournisseurs — bords", () => {
  it("ignore un logement sans fournisseur configuré", () => {
    const alertes = construireAlertesFournisseurs([
      logement("a", { etat: "erreur", ageMinutes: 2, seuilMinutes: 30 }, {
        fournisseurCode: "" as never,
      }),
    ]);
    expect(alertes).toHaveLength(0);
  });

  it("compte 0 échec quand le disjoncteur est ouvert sans compteur", () => {
    const alertes = construireAlertesFournisseurs([
      logement("a", null, {
        actif: false,
        disjoncteurOuvertLe: new Date("2026-11-19T08:00:00Z"),
        echecsConsecutifs: undefined,
      }),
    ]);
    expect(alertes[0]?.message).toContain("0 échecs");
  });

  it("trie un danger placé après une alerte", () => {
    const alertes = construireAlertesFournisseurs([
      logement("erreur", { etat: "erreur", ageMinutes: 2, seuilMinutes: 30 }),
      logement("jamais", { etat: "jamais", ageMinutes: null, seuilMinutes: 30 }),
    ]);
    expect(alertes.map((alerte) => alerte.logementId)).toEqual([
      "erreur",
      "jamais",
    ]);
  });

  it("compare des dangers dont l'un n'a pas d'âge", () => {
    const alertes = construireAlertesFournisseurs([
      logement("erreur-1", { etat: "erreur", ageMinutes: 2, seuilMinutes: 30 }),
      logement("pause", null, {
        actif: false,
        disjoncteurOuvertLe: new Date("2026-11-19T08:00:00Z"),
        echecsConsecutifs: 3,
      }),
      logement("erreur-2", { etat: "erreur", ageMinutes: 5, seuilMinutes: 30 }),
    ]);
    expect(alertes).toHaveLength(3);
    expect(alertes[0]?.logementId).toBe("erreur-2");
    expect(alertes[2]?.logementId).toBe("pause");
  });

  it("compare deux dangers sans âge", () => {
    const alertes = construireAlertesFournisseurs([
      logement("pause-a", null, {
        actif: false,
        disjoncteurOuvertLe: new Date("2026-11-19T08:00:00Z"),
        echecsConsecutifs: 3,
      }),
      logement("pause-b", null, {
        actif: false,
        disjoncteurOuvertLe: new Date("2026-11-19T09:00:00Z"),
        echecsConsecutifs: 4,
      }),
    ]);
    expect(alertes).toHaveLength(2);
  });

  it("compare les alertes de même sévérité par âge décroissant avec null à 0", () => {
    const alertes = construireAlertesFournisseurs([
      logement("jeune", { etat: "retard", ageMinutes: 20, seuilMinutes: 30 }),
      logement("vieux", { etat: "retard", ageMinutes: 60, seuilMinutes: 30 }),
      logement("jamais", { etat: "jamais", ageMinutes: null, seuilMinutes: 30 }),
    ]);
    expect(alertes.map((alerte) => alerte.logementId)).toEqual([
      "vieux",
      "jeune",
      "jamais",
    ]);
  });
});
