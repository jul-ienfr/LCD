import { describe, expect, it } from "vitest";
import { ListerPreuvesProprietaire } from "@/application/use-cases/preuves-proprietaire";
import type {
  AssignationProprietaire,
  LogementProprietaireRepository,
} from "@/application/ports/logement-proprietaire-repository";
import type { PhotoPreuveRepository } from "@/application/ports/photo-preuve-repository";
import type { Logement } from "@/domain/logement";
import { MissionRepositoryMemoire } from "../helpers/mission-repository-memoire";

/**
 * Preuves vues par le propriétaire — cas limites (couverture 100 %, FR-030) :
 * logement du portefeuille sans assignation correspondante → réglage inconnu,
 * replié sur le résumé.
 */

const TENANT = "tenant-1";
const PROPRIO = "user-proprio-1";
const LOGEMENT = "logement-a";

function logement(id: string): Logement {
  return {
    id,
    tenantId: TENANT,
    code: id,
    nom: `Logement ${id}`,
    coproVerifiee: true,
    strategiePrix: "equilibre",
    publication: "publiee",
    statut: "actif",
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-01T00:00:00Z"),
  };
}

class MandatsSansAssignation implements LogementProprietaireRepository {
  async listerLogements(): Promise<Logement[]> {
    return [logement(LOGEMENT)];
  }
  async listerAssignations(): Promise<AssignationProprietaire[]> {
    return [];
  }
  async assigner(): Promise<void> {}
  async retirer(): Promise<void> {}
}

class PhotosVides implements PhotoPreuveRepository {
  async listerParMenage() {
    return [];
  }
  async listerParLogement() {
    return [];
  }
  async trouverParId() {
    return null;
  }
  async totalOctetsParLogement() {
    return 0;
  }
  async listerPlusAnciennes() {
    return [];
  }
  async creer(): Promise<never> {
    throw new Error("non utilisé");
  }
  async supprimer() {
    return false;
  }
}

describe("ListerPreuvesProprietaire — cas limites", () => {
  it("replie sur le résumé quand aucune assignation ne correspond au logement", async () => {
    const resultats = await new ListerPreuvesProprietaire(
      new MandatsSansAssignation(),
      new MissionRepositoryMemoire(),
      new PhotosVides(),
    ).executer(TENANT, PROPRIO);

    expect(resultats).toHaveLength(1);
    expect(resultats[0]!.visibilite).toBe("resume");
    expect(resultats[0]!.visible).toBe(true);
    expect(resultats[0]!.photos).toEqual([]);
  });
});
