import { describe, expect, it } from "vitest";
import { ChangerActifUtilisateur } from "@/application/use-cases/changer-actif-utilisateur";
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
    password: "MotDePasse-2026!",
  });
}

describe("ChangerActifUtilisateur", () => {
  it("désactive puis réactive un compte ordinaire", async () => {
    const users = new UserRepositoryMemoire();
    const cible = await utilisateur(users);
    const cas = new ChangerActifUtilisateur(users);

    const desactive = await cas.executer({
      tenantId,
      id: cible.id,
      actif: false,
      acteurId: "admin-1",
      acteurRole: "admin",
    });
    expect(desactive.actif).toBe(false);

    const reactive = await cas.executer({
      tenantId,
      id: cible.id,
      actif: true,
      acteurId: "admin-1",
      acteurRole: "admin",
    });
    expect(reactive.actif).toBe(true);
  });

  it("refuse de désactiver son propre compte", async () => {
    const users = new UserRepositoryMemoire();
    const cible = await utilisateur(users);
    await expect(
      new ChangerActifUtilisateur(users).executer({
        tenantId,
        id: cible.id,
        actif: false,
        acteurId: cible.id,
      }),
    ).rejects.toThrow(/votre propre compte/);
  });

  it("refuse un utilisateur introuvable", async () => {
    const users = new UserRepositoryMemoire();
    await expect(
      new ChangerActifUtilisateur(users).executer({
        tenantId,
        id: "absent",
        actif: false,
        acteurId: "admin-1",
      }),
    ).rejects.toThrow(/introuvable/);
  });

  it("refuse qu'un admin ordinaire gère un super-administrateur", async () => {
    const users = new UserRepositoryMemoire();
    const cible = await utilisateur(users, "super_admin");
    await expect(
      new ChangerActifUtilisateur(users).executer({
        tenantId,
        id: cible.id,
        actif: false,
        acteurId: "admin-1",
        acteurRole: "admin",
      }),
    ).rejects.toThrow(/super-administrateur/);
  });

  it("refuse de désactiver le dernier administrateur actif", async () => {
    const users = new UserRepositoryMemoire();
    const seul = await utilisateur(users, "admin");
    await expect(
      new ChangerActifUtilisateur(users).executer({
        tenantId,
        id: seul.id,
        actif: false,
        acteurId: "autre-admin",
        acteurRole: "admin",
      }),
    ).rejects.toThrow(/dernier administrateur actif/);
  });

  it("autorise la désactivation d'un admin quand un autre reste actif", async () => {
    const users = new UserRepositoryMemoire();
    const premier = await utilisateur(users, "admin");
    await utilisateur(users, "admin");
    const resultat = await new ChangerActifUtilisateur(users).executer({
      tenantId,
      id: premier.id,
      actif: false,
      acteurId: "autre-admin",
      acteurRole: "admin",
    });
    expect(resultat.actif).toBe(false);
  });

  it("signale un échec de mise à jour du dépôt", async () => {
    const users = new UserRepositoryMemoire();
    const cible = await utilisateur(users);
    // `changerActif` renvoie null : la cible a disparu entre la lecture et l'écriture.
    users.changerActif = async () => null;

    await expect(
      new ChangerActifUtilisateur(users).executer({
        tenantId,
        id: cible.id,
        actif: false,
        acteurId: "admin-1",
      }),
    ).rejects.toThrow(/Mise à jour impossible/);
  });

  it("un super-admin peut administrer un super-administrateur", async () => {
    const users = new UserRepositoryMemoire();
    const cible = await utilisateur(users, "super_admin");
    await utilisateur(users, "super_admin");
    const resultat = await new ChangerActifUtilisateur(users).executer({
      tenantId,
      id: cible.id,
      actif: false,
      acteurId: "autre-super-admin",
      acteurRole: "super_admin",
    });
    expect(resultat.actif).toBe(false);
  });
});
