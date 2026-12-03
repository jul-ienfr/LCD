import { describe, expect, it } from "vitest";
import { CreerAccesSerrure } from "@/application/use-cases/creer-acces-serrure";
import type {
  AccesSerrureRepository,
  AccesSerrureRow,
} from "@/application/ports/guides-repository";
import type { SerrureConnecteePort } from "@/application/ports/serrure-connectee";

/**
 * Création d'accès serrure — cas limites (couverture 100 %, FR-030) : rejeu
 * d'une ligne sans code ni fournisseur renseignés, et réservation omise.
 */

const TENANT = "11111111-1111-4111-8111-111111111111";
const LOGEMENT = "22222222-2222-4222-8222-222222222222";

const EXISTANT: AccesSerrureRow = {
  id: "acces-1",
  tenantId: TENANT,
  logementId: LOGEMENT,
  reservationId: null,
  ref: "ACC-22222222-20270610",
  type: "manuel",
  code: null,
  statut: "actif",
  fournisseur: null,
  valideDe: "2027-06-10T15:00:00.000Z",
  valideA: "2027-06-17T11:00:00.000Z",
  expireLe: null,
  note: null,
  revoqueLe: null,
  revoquePar: null,
  externalId: null,
};

function serrureIndisponible(): SerrureConnecteePort {
  return {
    nom: "Nuki",
    estDisponible: () => false,
    creerCode: async () => ({ externalId: "x" }),
    revoquerCode: async () => {},
  };
}

describe("CreerAccesSerrure — cas limites", () => {
  it("rejoue un accès existant sans code ni fournisseur (valeurs de repli)", async () => {
    const repo = {
      trouverParRef: async () => EXISTANT,
    } as unknown as AccesSerrureRepository;

    const resultat = await new CreerAccesSerrure(repo, serrureIndisponible()).executer({
      tenantId: TENANT,
      logementId: LOGEMENT,
      arrivee: "2027-06-10",
      depart: "2027-06-17",
    });

    expect(resultat.existant).toBe(true);
    expect(resultat.code).toBe("");
    expect(resultat.fournisseur).toBe("manuel");
  });

  it("persiste une réservation nulle quand elle est omise", async () => {
    let recu: { reservationId?: string | null } | null = null;
    const repo = {
      trouverParRef: async () => null,
      creer: async (_tenantId: string, data: { reservationId?: string | null }) => {
        recu = data;
        return { id: "acces-2", cree: true };
      },
    } as unknown as AccesSerrureRepository;

    const resultat = await new CreerAccesSerrure(repo, serrureIndisponible()).executer({
      tenantId: TENANT,
      logementId: LOGEMENT,
      arrivee: "2027-06-10",
      depart: "2027-06-17",
    });

    expect(resultat.existant).toBe(false);
    expect(resultat.fournisseur).toBe("manuel");
    expect(recu).not.toBeNull();
    expect(recu!.reservationId).toBeNull();
  });
});
