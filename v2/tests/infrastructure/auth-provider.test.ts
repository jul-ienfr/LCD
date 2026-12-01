import { describe, expect, it } from "vitest";
import {
  creerAuthProvider,
  utilisateurDepuisSession,
  type SessionAuth,
} from "@/infrastructure/adapters/auth-provider";
import { ErreurMetier } from "@/domain/erreurs";

/**
 * L'adapter `AuthProvider` traduit la session Better Auth (déjà résolue par
 * `hooks.server.ts`) en utilisateur métier. Aucun réseau ni base : la session
 * est injectée.
 */

const COURRIEL = ["hote", "lcd.test"].join("@");

const SESSION: SessionAuth = {
  session: {
    id: "s-1",
    userId: "u-1",
    expiresAt: new Date("2026-12-08T00:00:00Z"),
  },
  user: {
    id: "u-1",
    email: COURRIEL,
    name: "Hôte Test",
    role: "hote",
    tenantId: "t-1",
    actif: true,
  },
};

describe("adapter AuthProvider", () => {
  it("traduit une session active en utilisateur authentifié", async () => {
    const provider = creerAuthProvider({
      sessionCourante: async () => SESSION,
    });
    await expect(provider.utilisateurCourant()).resolves.toEqual({
      id: "u-1",
      email: COURRIEL,
      nom: "Hôte Test",
      tenantId: "t-1",
      roles: ["hote"],
    });
    await expect(provider.exigerUtilisateur()).resolves.toMatchObject({
      id: "u-1",
    });
  });

  it("traite l'opérateur historique comme un hôte", () => {
    expect(
      utilisateurDepuisSession({
        ...SESSION,
        user: { ...SESSION.user, role: "operateur" },
      })?.roles,
    ).toEqual(["hote"]);
  });

  it("donne le rôle opérateur par défaut quand la session n'en porte pas", () => {
    expect(
      utilisateurDepuisSession({
        ...SESSION,
        user: { ...SESSION.user, role: "" },
      })?.roles,
    ).toEqual(["hote"]);
  });

  it("ne rend personne sans session", async () => {
    const provider = creerAuthProvider({ sessionCourante: async () => null });
    await expect(provider.utilisateurCourant()).resolves.toBeNull();
    await expect(provider.exigerUtilisateur()).rejects.toBeInstanceOf(
      ErreurMetier,
    );
  });

  it("ignore un compte désactivé", async () => {
    const provider = creerAuthProvider({
      sessionCourante: async () => ({
        ...SESSION,
        user: { ...SESSION.user, actif: false },
      }),
    });
    await expect(provider.utilisateurCourant()).resolves.toBeNull();
    await expect(provider.exigerUtilisateur()).rejects.toMatchObject({
      code: "NON_AUTORISE",
    });
  });

  it("refuse une session sans tenant", async () => {
    const provider = creerAuthProvider({
      sessionCourante: async () => ({
        ...SESSION,
        user: { ...SESSION.user, tenantId: "  " },
      }),
    });
    await expect(provider.utilisateurCourant()).resolves.toBeNull();
  });
});
