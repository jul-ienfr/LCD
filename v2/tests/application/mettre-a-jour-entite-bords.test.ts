import { beforeEach, describe, expect, it } from "vitest";
import { MettreAJourEntite } from "@/application/use-cases/mettre-a-jour-entite";
import type { Tenant } from "@/domain/tenant";
import { TenantRepositoryMemoire } from "../helpers/tenant-repository-memoire";

const TENANT = "t-entite0001";

function tenant(): Tenant {
  return {
    id: TENANT,
    slug: "lcd",
    nom: "LCD Parc",
    nature: "nom_propre",
    regime: "micro_bic_non_classe",
    tva: "non",
    siren: null,
    adresse: null,
    mentionsLegales: null,
    statut: "actif",
    ventesSuspendues: false,
    ventesSuspenduesMotif: null,
    ventesSuspenduesLe: null,
    lectureSeule: false,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

const valide = {
  tenantId: TENANT,
  nom: "LCD Parc",
  nature: "nom_propre",
  regime: "micro_bic_non_classe",
  tva: "non",
  siren: null,
  adresse: null,
  mentionsLegales: null,
};

describe("mise à jour de l'entité — validations complémentaires", () => {
  let useCase: MettreAJourEntite;

  beforeEach(() => {
    const repo = new TenantRepositoryMemoire();
    repo.ajouter(tenant());
    useCase = new MettreAJourEntite(repo);
  });

  it("refuse un nom trop court", async () => {
    await expect(
      useCase.executer({ ...valide, nom: " A " }),
    ).rejects.toMatchObject({ code: "TENANT_INVALIDE" });
  });

  it("refuse une nature juridique inconnue", async () => {
    await expect(
      useCase.executer({ ...valide, nature: "inconnue" }),
    ).rejects.toMatchObject({ code: "TENANT_INVALIDE" });
  });

  it("refuse un régime de TVA inconnu", async () => {
    await expect(
      useCase.executer({ ...valide, tva: "inconnue" }),
    ).rejects.toMatchObject({ code: "TENANT_INVALIDE" });
  });

  it("refuse une adresse de plus de 500 caractères", async () => {
    await expect(
      useCase.executer({ ...valide, adresse: "x".repeat(501) }),
    ).rejects.toMatchObject({ code: "TENANT_INVALIDE" });
  });

  it("refuse des mentions légales de plus de 2 000 caractères", async () => {
    await expect(
      useCase.executer({ ...valide, mentionsLegales: "x".repeat(2_001) }),
    ).rejects.toMatchObject({ code: "TENANT_INVALIDE" });
  });
});
