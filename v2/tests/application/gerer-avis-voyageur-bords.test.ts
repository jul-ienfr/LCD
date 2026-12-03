import { describe, expect, it } from "vitest";
import {
  DeposerAvisVoyageur,
  InviterAvisVoyageur,
  ModererAvisVoyageur,
} from "@/application/use-cases/gerer-avis-voyageur";
import type { AvisVoyageurRepository } from "@/application/ports/avis-voyageur-repository";
import type { AvisVoyageur } from "@/domain/avis-voyageur";

const TENANT = "t-avis0001";
const RESERVATION = "reservation-abcdef12";
const LOGEMENT = "l-avis0002";

function avis(over: Partial<AvisVoyageur> = {}): AvisVoyageur {
  return {
    id: "avis-1",
    ref: "AVIS-RESERVAT",
    reservationId: RESERVATION,
    logementId: LOGEMENT,
    note: null,
    commentaire: null,
    statut: "invite",
    inviteLe: "2027-06-18T09:00:00.000Z",
    recuLe: null,
    publieLe: null,
    reponseHote: null,
    ...over,
  };
}

function depot(over: Partial<AvisVoyageurRepository>): AvisVoyageurRepository {
  return {
    enregistrer: async () => ({ id: "avis-1", cree: true }),
    trouverParId: async () => null,
    trouverParRef: async () => null,
    trouverParReservation: async () => null,
    lister: async () => [],
    listerPublies: async () => [],
    mettreAJour: async () => null,
    ...over,
  };
}

describe("avis voyageur — courses et dépôts impossibles", () => {
  it("relit l'avis quand l'insertion concurrente n'a rien créé", async () => {
    const existant = avis();
    const resultat = await new InviterAvisVoyageur(
      depot({
        enregistrer: async () => ({ id: existant.id, cree: false }),
        trouverParId: async () => existant,
      }),
    ).executer({
      tenantId: TENANT,
      reservationId: RESERVATION,
      logementId: LOGEMENT,
      depart: "2027-06-17",
    });

    expect(resultat.cree).toBe(false);
    expect(resultat.avis.id).toBe(existant.id);
  });

  it("échoue quand l'insertion concurrente reste introuvable", async () => {
    await expect(
      new InviterAvisVoyageur(
        depot({ enregistrer: async () => ({ id: "avis-perdu", cree: false }) }),
      ).executer({
        tenantId: TENANT,
        reservationId: RESERVATION,
        logementId: LOGEMENT,
        depart: "2027-06-17",
      }),
    ).rejects.toMatchObject({ code: "AVIS_INVALIDE" });
  });

  it("échoue si le dépôt de l'avis ne persiste rien", async () => {
    await expect(
      new DeposerAvisVoyageur(
        depot({ trouverParReservation: async () => avis() }),
      ).executer({ tenantId: TENANT, reservationId: RESERVATION, note: 4 }),
    ).rejects.toMatchObject({ code: "AVIS_INVALIDE" });
  });

  it("échoue si la modération ne persiste rien", async () => {
    await expect(
      new ModererAvisVoyageur(
        depot({
          trouverParId: async () => avis({ statut: "recu" }),
        }),
      ).executer({ tenantId: TENANT, avisId: "avis-1", action: "publier" }),
    ).rejects.toMatchObject({ code: "AVIS_INVALIDE" });
  });

  it("applique un motif de masquage vide et une réponse vide par défaut", async () => {
    const repo = depot({
      trouverParId: async () => avis({ statut: "publie" }),
      mettreAJour: async (_t, entree) => entree,
    });
    await expect(
      new ModererAvisVoyageur(repo).executer({
        tenantId: TENANT,
        avisId: "avis-1",
        action: "masquer",
      }),
    ).rejects.toMatchObject({ code: "AVIS_INVALIDE" });

    const recu = depot({
      trouverParId: async () => avis({ statut: "recu" }),
      mettreAJour: async (_t, entree) => entree,
    });
    await expect(
      new ModererAvisVoyageur(recu).executer({
        tenantId: TENANT,
        avisId: "avis-1",
        action: "repondre",
      }),
    ).rejects.toMatchObject({ code: "AVIS_INVALIDE" });
  });
});
