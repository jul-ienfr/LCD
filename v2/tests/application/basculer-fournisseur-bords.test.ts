import { describe, expect, it } from "vitest";
import { BasculerFournisseur } from "@/application/use-cases/basculer-fournisseur";
import type { FournisseurRepository } from "@/application/ports/fournisseur-repository";
import { FournisseurRepositoryMemoire } from "../helpers/fournisseur-repository-memoire";

/**
 * Bascule d'affectation — cas limites (couverture 100 %, FR-030) : liste des
 * activations indisponible et bascule impossible côté dépôt.
 */

const TENANT = "11111111-1111-4111-8111-111111111111";
const LOGEMENT = "22222222-2222-4222-8222-222222222222";

async function base(): Promise<FournisseurRepositoryMemoire> {
  const repo = new FournisseurRepositoryMemoire();
  await repo.definirActivation("beds24", true, "test");
  await repo.affecter({
    tenantId: TENANT,
    logementId: LOGEMENT,
    fournisseurCode: "beds24",
    externalPropertyId: "prop-1",
    externalRoomTypeId: "room-1",
    externalRatePlanId: null,
  });
  return repo;
}

describe("BasculerFournisseur — cas limites", () => {
  it("accepte la reprise quand la liste des activations est indisponible", async () => {
    const repo = await base();
    const partiel = {
      trouverAffectation: repo.trouverAffectation.bind(repo),
      listerActivations: async () => null,
      basculerActivation: repo.basculerActivation.bind(repo),
    } as unknown as FournisseurRepository;

    const resultat = await new BasculerFournisseur(partiel).executer({
      tenantId: TENANT,
      logementId: LOGEMENT,
      actif: true,
    });

    expect(resultat.actif).toBe(true);
  });

  it("refuse quand la bascule échoue côté dépôt", async () => {
    const repo = await base();
    const partiel = {
      trouverAffectation: repo.trouverAffectation.bind(repo),
      listerActivations: repo.listerActivations.bind(repo),
      basculerActivation: async () => null,
    } as unknown as FournisseurRepository;

    await expect(
      new BasculerFournisseur(partiel).executer({
        tenantId: TENANT,
        logementId: LOGEMENT,
        actif: false,
      }),
    ).rejects.toMatchObject({ code: "FOURNISSEUR_INVALIDE" });
  });
});
