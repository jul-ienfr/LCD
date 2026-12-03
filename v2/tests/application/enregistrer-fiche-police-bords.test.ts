import { describe, expect, it } from "vitest";
import type { FichesPoliceRepository } from "@/application/ports/fiches-police-repository";
import { EnregistrerFichePolice } from "@/application/use-cases/enregistrer-fiche-police";
import type { FichePolice, NouvelleFichePolice } from "@/domain/fiche-police";
import { LOGEMENT, TENANT } from "../helpers/identifiants-bords";
import { ReservationRepositoryMemoire } from "../helpers/reservation-repository-memoire";

class FichesPoliceMemoire implements FichesPoliceRepository {
  items: FichePolice[] = [];

  async enregistrer(fiche: NouvelleFichePolice): Promise<FichePolice> {
    const creee: FichePolice = { ...fiche, id: crypto.randomUUID() };
    this.items.push(creee);
    return creee;
  }

  async listerParReservation(
    tenantId: string,
    reservationId: string,
  ): Promise<FichePolice[]> {
    return this.items.filter(
      (f) => f.tenantId === tenantId && f.reservationId === reservationId,
    );
  }

  async lister(tenantId: string): Promise<FichePolice[]> {
    return this.items.filter((f) => f.tenantId === tenantId);
  }

  async purgerExpirees(): Promise<number> {
    return 0;
  }
}

const contact = "0612345678";

const input = {
  ref: "police-ref-0001",
  nom: " Dupont ",
  prenoms: " Marie ",
  nationalite: " Française ",
  dateNaissance: "1990-04-12",
  lieuNaissance: " Lyon ",
  domicile: " 12 rue des Fleurs, 69003 Lyon ",
  telephone: contact,
};

async function preparer() {
  const reservations = new ReservationRepositoryMemoire();
  const reservation = await reservations.creer({
    tenantId: TENANT,
    logementId: LOGEMENT,
    ref: "RESA-POLICE-BORDS",
    voyageurs: 2,
    debut: "2026-11-01",
    fin: "2026-11-05",
    montantCentimes: 50_000,
  });
  return { reservations, reservation };
}

describe("EnregistrerFichePolice — bords", () => {
  it("utilise l'horloge système par défaut et rattache l'email optionnel", async () => {
    const { reservations, reservation } = await preparer();
    const fiches = new FichesPoliceMemoire();
    const avant = Date.now();
    const fiche = await new EnregistrerFichePolice(
      fiches,
      reservations,
    ).executer({
      tenantId: TENANT,
      reservationId: reservation.id,
      ...input,
      email: "   ",
    });

    expect(fiche.email).toBeNull();
    expect(fiche.purgeAt.getTime()).toBeGreaterThanOrEqual(avant);
    expect(fiches.items).toHaveLength(1);
  });

  it("refuse une référence de fiche invalide", async () => {
    const { reservations, reservation } = await preparer();
    const fiches = new FichesPoliceMemoire();
    await expect(
      new EnregistrerFichePolice(fiches, reservations).executer({
        tenantId: TENANT,
        reservationId: reservation.id,
        ...input,
        ref: "court",
      }),
    ).rejects.toMatchObject({ code: "FICHE_POLICE_INVALIDE" });
    expect(fiches.items).toHaveLength(0);
  });
});
