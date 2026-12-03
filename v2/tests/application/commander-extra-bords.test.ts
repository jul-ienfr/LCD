import { describe, expect, it } from "vitest";
import { CommanderExtra } from "@/application/use-cases/commander-extra";
import { CreerExtra } from "@/application/use-cases/creer-extra";
import { CreerReservation } from "@/application/use-cases/creer-reservation";
import { BlocageRepositoryMemoire } from "../helpers/blocage-repository-memoire";
import { CommandeExtraRepositoryMemoire } from "../helpers/commande-extra-repository-memoire";
import { ExtraRepositoryMemoire } from "../helpers/extra-repository-memoire";
import { ReservationRepositoryMemoire } from "../helpers/reservation-repository-memoire";

const tenantId = "t-extra0001";
const logementId = "l-extra0002";

async function contexte() {
  const reservations = new ReservationRepositoryMemoire();
  const reservation = await new CreerReservation(
    reservations,
    new BlocageRepositoryMemoire(),
  ).executer({
    tenantId,
    logementId,
    ref: "resa-extra-bords",
    voyageurs: 2,
    debut: "2026-12-01",
    fin: "2026-12-05",
    montantCentimes: 50_000,
  });
  const extras = new ExtraRepositoryMemoire();
  const extra = await new CreerExtra(extras).executer({
    tenantId,
    code: "panier",
    nom: "Panier",
    prixCentimes: 1_000,
  });
  const commandes = new CommandeExtraRepositoryMemoire();
  return { reservations, reservation, extras, extra, commandes };
}

describe("CommanderExtra — validations complémentaires", () => {
  it("refuse une référence invalide et une quantité hors bornes", async () => {
    const { reservations, extras, reservation, extra, commandes } =
      await contexte();
    const cas = new CommanderExtra(commandes, extras, reservations);
    await expect(
      cas.executer({
        tenantId,
        reservationId: reservation.id,
        extraId: extra.id,
        quantite: 1,
        ref: "x",
      }),
    ).rejects.toMatchObject({ code: "EXTRA_INVALIDE" });
    await expect(
      cas.executer({
        tenantId,
        reservationId: reservation.id,
        extraId: extra.id,
        quantite: 21,
        ref: "ext-00000010",
      }),
    ).rejects.toMatchObject({ code: "EXTRA_INVALIDE" });
  });

  it("refuse une réservation introuvable", async () => {
    const { reservations, extras, extra, commandes } = await contexte();
    await expect(
      new CommanderExtra(commandes, extras, reservations).executer({
        tenantId,
        reservationId: "absente",
        extraId: extra.id,
        quantite: 1,
        ref: "ext-00000011",
      }),
    ).rejects.toMatchObject({ code: "RESERVATION_INTROUVABLE" });
  });

  it("refuse un extra inconnu", async () => {
    const { reservations, extras, reservation, commandes } = await contexte();
    await expect(
      new CommanderExtra(commandes, extras, reservations).executer({
        tenantId,
        reservationId: reservation.id,
        extraId: "absent",
        quantite: 1,
        ref: "ext-00000012",
      }),
    ).rejects.toMatchObject({ code: "EXTRA_INVALIDE" });
  });
});
