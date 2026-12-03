import { describe, expect, it } from "vitest";
import { ChangerRoleUtilisateur } from "@/application/use-cases/changer-role-utilisateur";
import type { UserRepository, UtilisateurTenant } from "@/application/ports/user-repository";
import { UserRepositoryMemoire } from "../helpers/user-repository-memoire";

/**
 * Changement de rôle — cas limites (couverture 100 %, FR-030) : mise à jour
 * impossible côté dépôt.
 */

const TENANT = "11111111-1111-4111-8111-111111111111";

function utilisateur(surcharge: Partial<UtilisateurTenant> = {}): UtilisateurTenant {
  return {
    id: "hote-1",
    tenantId: TENANT,
    email: "contact@example.com",
    name: "Hôte",
    role: "hote",
    actif: true,
    ...surcharge,
  };
}

describe("ChangerRoleUtilisateur — cas limites", () => {
  it("refuse quand le dépôt ne peut pas écrire le nouveau rôle", async () => {
    const cible = utilisateur();
    const repo: UserRepository = {
      trouverParId: async () => cible,
      compterActifsParRole: async () => 2,
      changerRole: async () => null,
    } as unknown as UserRepository;

    await expect(
      new ChangerRoleUtilisateur(repo).executer({
        tenantId: TENANT,
        id: cible.id,
        role: "comptable",
        acteurId: "admin-1",
      }),
    ).rejects.toMatchObject({
      code: "UTILISATEUR_INVALIDE",
      message: "Mise à jour impossible.",
    });
  });

  it("laisse un admin inactif sortir du rôle sans vérifier le dernier admin", async () => {
    const cible = utilisateur({ role: "admin", actif: false });
    const repo = new UserRepositoryMemoire();
    repo.rows.push(cible, utilisateur({ id: "admin-2", role: "comptable" }));

    const resultat = await new ChangerRoleUtilisateur(repo).executer({
      tenantId: TENANT,
      id: cible.id,
      role: "comptable",
      acteurId: "admin-x",
    });

    expect(resultat.role).toBe("comptable");
  });
});
