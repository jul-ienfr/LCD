import { describe, expect, it } from "vitest";
import { DeplacerReservation } from "@/application/use-cases/deplacer-reservation";
import { BlocageRepositoryMemoire } from "../helpers/blocage-repository-memoire";
import { ReservationRepositoryMemoire } from "../helpers/reservation-repository-memoire";

const tenantId = "11111111-1111-4111-8111-111111111111";
const autreTenant = "99999999-9999-4999-8999-999999999999";
const logementId = "22222222-2222-4222-8222-222222222222";

function equipement() {
  const repo = new ReservationRepositoryMemoire();
  const blocages = new BlocageRepositoryMemoire();
  return { repo, blocages, uc: new DeplacerReservation(repo, blocages) };
}

async function creerBase(repo: ReservationRepositoryMemoire) {
  return repo.creer({
    tenantId,
    logementId,
    ref: "resa-001",
    voyageurs: 2,
    debut: "2026-11-10",
    fin: "2026-11-13",
    montantCentimes: 30_000,
  });
}

describe("DeplacerReservation", () => {
  it("déplace un séjour et conserve sa durée", async () => {
    const { repo, uc } = equipement();
    const existante = await creerBase(repo);

    const { reservation: deplacee } = await uc.executer({
      tenantId,
      reservationId: existante.id,
      nouveauDebut: "2026-11-20",
    });

    expect(deplacee.debut).toBe("2026-11-20");
    expect(deplacee.fin).toBe("2026-11-23");
    expect(deplacee.ref).toBe("resa-001");
  });

  it("refuse un chevauchement avec une autre réservation", async () => {
    const { repo, uc } = equipement();
    const existante = await creerBase(repo);
    await repo.creer({
      tenantId,
      logementId,
      ref: "resa-002",
      voyageurs: 2,
      debut: "2026-11-14",
      fin: "2026-11-16",
      montantCentimes: 20_000,
    });

    await expect(
      uc.executer({
        tenantId,
        reservationId: existante.id,
        nouveauDebut: "2026-11-13",
      }),
    ).rejects.toMatchObject({ code: "RESERVATION_CHEVAUCHEMENT" });
    expect((await repo.trouverParId(tenantId, existante.id))?.debut).toBe(
      "2026-11-10",
    );
  });

  it("refuse un chevauchement avec un blocage OTA", async () => {
    const { repo, blocages, uc } = equipement();
    const existante = await creerBase(repo);
    await blocages.creer({
      tenantId,
      logementId,
      ref: "ota-1",
      debut: "2026-11-20",
      fin: "2026-11-22",
    });

    await expect(
      uc.executer({
        tenantId,
        reservationId: existante.id,
        nouveauDebut: "2026-11-20",
      }),
    ).rejects.toMatchObject({ code: "RESERVATION_BLOCAGE" });
  });

  it("refuse une réservation d'un autre tenant", async () => {
    const { repo, uc } = equipement();
    const existante = await creerBase(repo);

    await expect(
      uc.executer({
        tenantId: autreTenant,
        reservationId: existante.id,
        nouveauDebut: "2026-11-20",
      }),
    ).rejects.toMatchObject({ code: "RESERVATION_INTROUVABLE" });
  });

  it("refuse une date invalide", async () => {
    const { repo, uc } = equipement();
    const existante = await creerBase(repo);

    await expect(
      uc.executer({
        tenantId,
        reservationId: existante.id,
        nouveauDebut: "2026-02-31",
      }),
    ).rejects.toMatchObject({ code: "RESERVATION_DATES_INVALIDES" });
  });
});
