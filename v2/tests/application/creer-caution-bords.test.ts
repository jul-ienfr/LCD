import { describe, expect, it } from "vitest";
import { CreerCaution } from "@/application/use-cases/creer-caution";
import { CreerReservation } from "@/application/use-cases/creer-reservation";
import { BlocageRepositoryMemoire } from "../helpers/blocage-repository-memoire";
import { CautionRepositoryMemoire } from "../helpers/caution-repository-memoire";
import { INCONNU, LOGEMENT, TENANT } from "../helpers/identifiants-bords";
import { ReservationRepositoryMemoire } from "../helpers/reservation-repository-memoire";

async function contexte() {
  const reservations = new ReservationRepositoryMemoire();
  const reservation = await new CreerReservation(
    reservations,
    new BlocageRepositoryMemoire(),
  ).executer({
    tenantId: TENANT,
    logementId: LOGEMENT,
    ref: "resa-caution-mode",
    voyageurs: 2,
    debut: "2027-02-01",
    fin: "2027-02-05",
    montantCentimes: 80_000,
  });
  const cautions = new CautionRepositoryMemoire();
  return {
    reservations,
    reservation,
    cautions,
    creer: new CreerCaution(cautions, reservations),
  };
}

describe("CreerCaution — bords", () => {
  it("refuse un montant invalide (nul)", async () => {
    const { reservation, creer } = await contexte();
    await expect(
      creer.executer({
        tenantId: TENANT,
        reservationId: reservation.id,
        montantCentimes: 0,
      }),
    ).rejects.toMatchObject({ code: "CAUTION_INVALIDE" });
  });

  it("refuse des notes trop longues", async () => {
    const { reservation, creer } = await contexte();
    await expect(
      creer.executer({
        tenantId: TENANT,
        reservationId: reservation.id,
        montantCentimes: 50_000,
        notes: "a".repeat(1_001),
      }),
    ).rejects.toMatchObject({ code: "CAUTION_INVALIDE" });
  });

  it("refuse une réservation introuvable", async () => {
    const { creer } = await contexte();
    await expect(
      creer.executer({
        tenantId: TENANT,
        reservationId: INCONNU,
        montantCentimes: 50_000,
      }),
    ).rejects.toMatchObject({ code: "CAUTION_INVALIDE" });
  });

  it("ramène des notes vides à null", async () => {
    const { reservation, creer } = await contexte();
    const resultat = await creer.executer({
      tenantId: TENANT,
      reservationId: reservation.id,
      montantCentimes: 50_000,
      notes: "   ",
    });
    expect(resultat.caution.notes).toBeNull();
  });
});
