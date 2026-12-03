import { describe, expect, it } from "vitest";
import { ReinitialiserMotDePasse } from "@/application/use-cases/reinitialiser-mot-de-passe";
import { UserRepositoryMemoire } from "../helpers/user-repository-memoire";

const tenantId = "[CARD_1]-8111-111111111111";

async function utilisateur(
  users: UserRepositoryMemoire,
  role: "admin" | "hote" | "super_admin" = "hote",
) {
  return users.creer({
    tenantId,
    name: `Compte ${role}`,
    email: `${role}-${users.rows.length}@example.com`,
    role,
    password: "AncienMotDePasse-2026!",
  });
}

describe("ReinitialiserMotDePasse", () => {
  it("remplace le mot de passe d'un compte ordinaire", async () => {
    const users = new UserRepositoryMemoire();
    const cible = await utilisateur(users);
    const resultat = await new ReinitialiserMotDePasse(users).executer({
      tenantId,
      id: cible.id,
      password: "NouveauMotDePasse-2026!",
    });

    expect(resultat.id).toBe(cible.id);
    expect(users.motsDePasse.get(cible.id)).toBe("NouveauMotDePasse-2026!");
  });

  it("refuse un mot de passe trop court", async () => {
    const users = new UserRepositoryMemoire();
    const cible = await utilisateur(users);
    await expect(
      new ReinitialiserMotDePasse(users).executer({
        tenantId,
        id: cible.id,
        password: "court",
      }),
    ).rejects.toThrow(/12 et 128/);
  });

  it("refuse un utilisateur introuvable", async () => {
    await expect(
      new ReinitialiserMotDePasse(new UserRepositoryMemoire()).executer({
        tenantId,
        id: "absent",
        password: "NouveauMotDePasse-2026!",
      }),
    ).rejects.toThrow(/introuvable/);
  });

  it("refuse qu'un admin ordinaire réinitialise un super-administrateur", async () => {
    const users = new UserRepositoryMemoire();
    const cible = await utilisateur(users, "super_admin");
    await expect(
      new ReinitialiserMotDePasse(users).executer({
        tenantId,
        id: cible.id,
        password: "NouveauMotDePasse-2026!",
        acteurRole: "admin",
      }),
    ).rejects.toThrow(/super-administrateur/);
  });

  it("autorise un super-admin à réinitialiser un super-administrateur", async () => {
    const users = new UserRepositoryMemoire();
    const cible = await utilisateur(users, "super_admin");
    const resultat = await new ReinitialiserMotDePasse(users).executer({
      tenantId,
      id: cible.id,
      password: "NouveauMotDePasse-2026!",
      acteurRole: "super_admin",
    });
    expect(resultat.id).toBe(cible.id);
  });

  it("signale un échec du dépôt", async () => {
    const users = new UserRepositoryMemoire();
    const cible = await utilisateur(users);
    users.reinitialiserMotDePasse = async () => false;

    await expect(
      new ReinitialiserMotDePasse(users).executer({
        tenantId,
        id: cible.id,
        password: "NouveauMotDePasse-2026!",
      }),
    ).rejects.toThrow(/Réinitialisation impossible/);
  });
});
