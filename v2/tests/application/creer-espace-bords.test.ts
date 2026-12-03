import { describe, expect, it } from "vitest";
import { CreerEspace } from "@/application/use-cases/creer-espace";
import { LogementRepositoryMemoire } from "../helpers/logement-repository-memoire";
import { TenantRepositoryMemoire } from "../helpers/tenant-repository-memoire";
import {
  UserRepositoryMemoire,
} from "../helpers/user-repository-memoire";

const BASE = {
  acteurRole: "super_admin",
  slug: "parc-nord",
  nom: "Parc Nord",
  adminNom: "Julie Martin",
  adminEmail: "julie.martin@parc-nord.fr",
  adminPassword: "MotDePasse-2026!",
  logementCode: "LOG-1",
  logementNom: "Santa Severa",
} as const;

/** Tenant dont la suppression échoue : le nettoyage ne peut pas aboutir. */
class TenantsSuppressionKO extends TenantRepositoryMemoire {
  override async supprimer(): Promise<void> {
    throw new Error("suppression refusée");
  }
}

/** Comptes dont la création échoue de façon contrôlée. */
class UsersCreationKO extends UserRepositoryMemoire {
  constructor(private readonly erreur: unknown) {
    super();
  }
  override async creer(): Promise<never> {
    throw this.erreur;
  }
}

describe("CreerEspace — bords de compensation", () => {
  it("signale un nettoyage incomplet quand l'erreur est une Error", async () => {
    const cas = new CreerEspace(
      new TenantsSuppressionKO(),
      new UsersCreationKO(new Error("base indisponible")),
      new LogementRepositoryMemoire(),
    );

    await expect(cas.executer({ ...BASE })).rejects.toMatchObject({
      code: "TENANT_INVALIDE",
      message: expect.stringContaining("base indisponible"),
    });
  });

  it("signale un nettoyage incomplet quand l'erreur n'est pas une Error", async () => {
    const cas = new CreerEspace(
      new TenantsSuppressionKO(),
      new UsersCreationKO("panne brute"),
      new LogementRepositoryMemoire(),
    );

    await expect(cas.executer({ ...BASE })).rejects.toMatchObject({
      code: "TENANT_INVALIDE",
      message: expect.stringContaining("échec inconnu"),
    });
  });
});
