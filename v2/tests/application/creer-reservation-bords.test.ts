import { describe, expect, it } from "vitest";
import { CreerReservation } from "@/application/use-cases/creer-reservation";
import { BlocageRepositoryMemoire } from "../helpers/blocage-repository-memoire";
import { ReservationRepositoryMemoire } from "../helpers/reservation-repository-memoire";

const tenantId = "t-resa0001";
const logementId = "l-resa0002";
const EMAIL = ["camille.bords", "example.fr"].join("@");

function useCase() {
  return new CreerReservation(
    new ReservationRepositoryMemoire(),
    new BlocageRepositoryMemoire(),
  );
}

const base = {
  tenantId,
  logementId,
  ref: "resa-bords-01",
  clientNom: "Client Bords",
  voyageurs: 2,
  debut: "2026-11-15",
  fin: "2026-11-18",
  montantCentimes: 45_000,
};

describe("CreerReservation — validations complémentaires", () => {
  it("refuse un email invalide", async () => {
    await expect(
      useCase().executer({ ...base, clientEmail: "pas-un-email" }),
    ).rejects.toMatchObject({ code: "EMAIL_INVALIDE" });
  });

  it("exige le tenant et le logement", async () => {
    await expect(
      useCase().executer({ ...base, tenantId: "" }),
    ).rejects.toMatchObject({ code: "TENANT_INVALIDE" });
    await expect(
      useCase().executer({ ...base, logementId: "" }),
    ).rejects.toMatchObject({ code: "TENANT_INVALIDE" });
  });

  it("refuse une référence trop courte ou trop longue", async () => {
    await expect(
      useCase().executer({ ...base, ref: "x" }),
    ).rejects.toMatchObject({ code: "REF_INVALIDE" });
    await expect(
      useCase().executer({ ...base, ref: "x".repeat(65) }),
    ).rejects.toMatchObject({ code: "REF_INVALIDE" });
  });

  it("refuse un montant non entier ou négatif", async () => {
    await expect(
      useCase().executer({ ...base, montantCentimes: -1 }),
    ).rejects.toMatchObject({ code: "PRIX_INVALIDE" });
    await expect(
      useCase().executer({ ...base, montantCentimes: 1.5 }),
    ).rejects.toMatchObject({ code: "PRIX_INVALIDE" });
  });

  it("refuse un chevauchement causé par un blocage", async () => {
    const reservations = new ReservationRepositoryMemoire();
    const blocages = new BlocageRepositoryMemoire();
    await blocages.creer({
      tenantId,
      logementId,
      ref: "blocage-travaux",
      debut: "2026-11-16",
      fin: "2026-11-19",
      motif: "Travaux",
    });
    await expect(
      new CreerReservation(reservations, blocages).executer(base),
    ).rejects.toMatchObject({ code: "RESERVATION_CHEVAUCHE" });
  });

  it("normalise un email, une source et des champs facultatifs", async () => {
    const reservation = await useCase().executer({
      ...base,
      clientEmail: `  ${EMAIL}  `,
      source: "  Booking  ",
    });
    expect(reservation.clientEmail).toBe(EMAIL);
    expect(reservation.source).toBe("Booking");
  });

  it("laisse le nom du client vide quand il n'est pas fourni", async () => {
    const reservation = await useCase().executer({
      ...base,
      ref: "resa-sans-nom",
      clientNom: undefined,
    });
    expect(reservation.clientNom).toBeNull();
  });

  it("retombe sur la source directe et laisse le client vide", async () => {
    const reservation = await useCase().executer({ ...base, ref: "resa-02" });
    expect(reservation.source).toBe("direct");
    expect(reservation.clientEmail).toBeNull();
  });
});
