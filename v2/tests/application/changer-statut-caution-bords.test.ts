import { describe, expect, it } from "vitest";
import { ChangerStatutCaution } from "@/application/use-cases/changer-statut-caution";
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
    ref: "resa-caution-bords",
    voyageurs: 2,
    debut: "2027-02-01",
    fin: "2027-02-05",
    montantCentimes: 80_000,
  });
  const cautions = new CautionRepositoryMemoire();
  const creer = new CreerCaution(cautions, reservations);
  const changer = new ChangerStatutCaution(cautions);
  return { cautions, reservation, creer, changer };
}

describe("ChangerStatutCaution — bords", () => {
  it("refuse une caution introuvable", async () => {
    await expect(
      new ChangerStatutCaution(new CautionRepositoryMemoire()).executer({
        tenantId: TENANT,
        cautionId: INCONNU,
        statut: "recue",
      }),
    ).rejects.toMatchObject({ code: "CAUTION_INVALIDE" });
  });

  it("ne change rien si le statut est déjà le statut courant", async () => {
    const { reservation, creer, changer } = await contexte();
    const creee = await creer.executer({
      tenantId: TENANT,
      reservationId: reservation.id,
      montantCentimes: 50_000,
    });
    const resultat = await changer.executer({
      tenantId: TENANT,
      cautionId: creee.caution.id,
      statut: "attendue",
    });
    expect(resultat?.id).toBe(creee.caution.id);
    expect(resultat?.statut).toBe("attendue");
  });

  it("refuse une transition interdite (attendue → retenue)", async () => {
    const { reservation, creer, changer } = await contexte();
    const creee = await creer.executer({
      tenantId: TENANT,
      reservationId: reservation.id,
      montantCentimes: 50_000,
    });
    await expect(
      changer.executer({
        tenantId: TENANT,
        cautionId: creee.caution.id,
        statut: "retenue",
        montantRetenuCentimes: 10_000,
        motifRetenue: "Dégât",
      }),
    ).rejects.toMatchObject({ code: "CAUTION_INVALIDE" });
  });

  it("refuse un motif de retenue hors bornes", async () => {
    const { reservation, creer, changer } = await contexte();
    const creee = await creer.executer({
      tenantId: TENANT,
      reservationId: reservation.id,
      montantCentimes: 50_000,
    });
    await changer.executer({
      tenantId: TENANT,
      cautionId: creee.caution.id,
      statut: "recue",
    });
    await expect(
      changer.executer({
        tenantId: TENANT,
        cautionId: creee.caution.id,
        statut: "retenue",
        montantRetenuCentimes: 10_000,
        motifRetenue: "  ab  ",
      }),
    ).rejects.toMatchObject({ code: "CAUTION_INVALIDE" });
  });

  it("ramène un montant retenu absent à zéro, donc refuse", async () => {
    const { reservation, creer, changer } = await contexte();
    const creee = await creer.executer({
      tenantId: TENANT,
      reservationId: reservation.id,
      montantCentimes: 50_000,
    });
    await changer.executer({
      tenantId: TENANT,
      cautionId: creee.caution.id,
      statut: "recue",
    });
    await expect(
      changer.executer({
        tenantId: TENANT,
        cautionId: creee.caution.id,
        statut: "retenue",
        motifRetenue: "Dégât mobilier constaté",
      }),
    ).rejects.toMatchObject({ code: "CAUTION_INVALIDE" });
  });
});
