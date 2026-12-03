import { describe, expect, it } from "vitest";
import { ReinitialiserDeuxFacteurs } from "@/application/use-cases/reinitialiser-deux-facteurs";
import { UserRepositoryMemoire } from "../helpers/user-repository-memoire";

const tenantId = "[CARD_1]-8111-111111111111";

async function cible(
  users: UserRepositoryMemoire,
  role: "admin" | "hote" | "super_admin" = "hote",
) {
  const utilisateur = await users.creer({
    tenantId,
    name: `Compte ${role}`,
    email: `${role}-${users.rows.length}@example.com`,
    role,
    password: "MotDePasse-2026!",
  });
  users.activerDeuxFacteurs(utilisateur.id);
  return utilisateur;
}

describe("ReinitialiserDeuxFacteurs — bords", () => {
  it("refuse qu'un admin ordinaire gère un super-administrateur", async () => {
    const users = new UserRepositoryMemoire();
    const compte = await cible(users, "super_admin");
    await expect(
      new ReinitialiserDeuxFacteurs(users).executer({
        tenantId,
        id: compte.id,
        acteurId: "admin-1",
        acteurRole: "admin",
      }),
    ).rejects.toThrow(/super-administrateur/);
  });

  it("signale un échec du dépôt", async () => {
    const users = new UserRepositoryMemoire();
    const compte = await cible(users);
    users.supprimerDeuxFacteurs = async () => false;

    await expect(
      new ReinitialiserDeuxFacteurs(users).executer({
        tenantId,
        id: compte.id,
        acteurId: "admin-1",
      }),
    ).rejects.toThrow(/impossible/);
  });
});
