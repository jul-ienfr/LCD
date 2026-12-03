import { describe, expect, it } from "vitest";
import { DemanderExtra, demanderExtra } from "@/application/use-cases/demander-extra";
import { DemandesExtraRepositoryMemoire } from "../helpers/demandes-extra-repository-memoire";

/**
 * Demande d'extra — cas limites (couverture 100 %, FR-030) : raccourci
 * fonctionnel `demanderExtra()`.
 */

const TENANT = "11111111-1111-4111-8111-111111111111";
const LOGEMENT = "22222222-aaaa-4bbb-8ccc-2222-4222-8222-222222222222";
const RESERVATION = "33333333-aaaa-4bbb-8ccc-3333-4333-8333-333333333333";

describe("demanderExtra — raccourci fonctionnel", () => {
  it("crée une demande par le raccourci et reste idempotent au rejeu", async () => {
    const demandes = new DemandesExtraRepositoryMemoire();
    const input = {
      tenantId: TENANT,
      logementId: LOGEMENT,
      reservationId: RESERVATION,
      type: "depart-tardif",
      prixNuitCentimes: 20_000,
    };

    const premier = await demanderExtra(input, { demandes });
    expect(premier.cree).toBe(true);
    expect(premier.type).toBe("depart-tardif");

    const second = await demanderExtra(input, { demandes });
    expect(second.cree).toBe(false);
    expect(second.id).toBe(premier.id);
  });

  it("refuse un type inconnu avant toute écriture", async () => {
    const demandes = new DemandesExtraRepositoryMemoire();
    await expect(
      new DemanderExtra({ demandes }).executer({
        tenantId: TENANT,
        logementId: LOGEMENT,
        reservationId: RESERVATION,
        type: "inconnu",
        prixNuitCentimes: 20_000,
      }),
    ).rejects.toMatchObject({ code: "DEMANDE_EXTRA_INVALIDE" });
  });
});
