/**
 * Adaptateur web-push (spec 009, US10 / T031).
 *
 * Le module `web-push` et l'environnement sont remplacés : aucun réseau, aucune
 * clé réelle. On vérifie la disponibilité conditionnelle, la configuration
 * VAPID au premier envoi et le traitement d'un abonnement expiré (404/410)
 * qui ne doit pas lever. Le module garde un drapeau `configure` : chaque test
 * recharge une instance neuve avec `vi.resetModules()`.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

type EnvVapid = {
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
};

const etat = vi.hoisted(() => ({
  env: {
    VAPID_PUBLIC_KEY: "",
    VAPID_PRIVATE_KEY: "",
    VAPID_SUBJECT: "",
  } as EnvVapid,
  vapid: [] as unknown[][],
  envois: [] as unknown[],
  erreur: null as { statusCode?: number } | null,
}));

vi.mock("@/lib/env", () => ({
  get env() {
    return etat.env;
  },
}));

vi.mock("web-push", () => ({
  setVapidDetails: (...args: unknown[]) => etat.vapid.push(args),
  sendNotification: async (cible: unknown) => {
    if (etat.erreur) throw etat.erreur;
    etat.envois.push(cible);
    return { statusCode: 201 };
  },
}));

const notification = {
  titre: "3 nouveaux messages",
  corps: "2 arrivées aujourd'hui",
  url: "/hote/messages/fils",
};

const abonnement = {
  endpoint: "https://push.example.test/abc",
  keys: { p256dh: "cle-p256dh", auth: "secret-auth" },
};

async function charger() {
  vi.resetModules();
  return import("@/lib/server/web-push");
}

describe("adaptateur web-push (T031)", () => {
  beforeEach(() => {
    etat.env = {
      VAPID_PUBLIC_KEY: "",
      VAPID_PRIVATE_KEY: "",
      VAPID_SUBJECT: "",
    };
    etat.vapid.length = 0;
    etat.envois.length = 0;
    etat.erreur = null;
  });

  it("n'est disponible que si les deux clés VAPID sont présentes", async () => {
    const { pushDisponible, creerEnvoyeurPush } = await charger();
    expect(pushDisponible()).toBe(false);
    expect(creerEnvoyeurPush()).toBeNull();

    etat.env.VAPID_PUBLIC_KEY = "publique";
    expect(pushDisponible()).toBe(false);

    etat.env.VAPID_PRIVATE_KEY = "privee";
    expect(pushDisponible()).toBe(true);
    expect(creerEnvoyeurPush()).not.toBeNull();
  });

  it("configure VAPID au premier envoi et transmet l'abonnement", async () => {
    etat.env = {
      VAPID_PUBLIC_KEY: "publique",
      VAPID_PRIVATE_KEY: "privee",
      VAPID_SUBJECT: "mailto:[EMAIL_5]",
    };
    const { creerEnvoyeurPush } = await charger();
    const envoyeur = creerEnvoyeurPush()!;
    expect(envoyeur.publicKey).toBe("publique");

    const resultat = await envoyeur.envoyer(abonnement, notification);

    expect(resultat).toBe("envoye");
    expect(etat.vapid).toHaveLength(1);
    expect(etat.vapid[0]).toEqual([
      "mailto:[EMAIL_5]",
      "publique",
      "privee",
    ]);
    expect(etat.envois[0]).toBe(abonnement);
  });

  it("utilise le sujet VAPID par défaut sans WHATSAPP ou mailto fourni", async () => {
    etat.env = { VAPID_PUBLIC_KEY: "publique", VAPID_PRIVATE_KEY: "privee" };
    const { creerEnvoyeurPush } = await charger();
    await creerEnvoyeurPush()!.envoyer(abonnement, notification);
    expect(String(etat.vapid[0]?.[0])).toMatch(/^mailto:/);
  });

  it("signale un abonnement expiré sans lever", async () => {
    etat.env = { VAPID_PUBLIC_KEY: "publique", VAPID_PRIVATE_KEY: "privee" };
    const { creerEnvoyeurPush } = await charger();
    const envoyeur = creerEnvoyeurPush()!;

    for (const statut of [404, 410]) {
      etat.erreur = { statusCode: statut };
      await expect(envoyeur.envoyer(abonnement, notification)).resolves.toBe(
        "expire",
      );
    }
  });

  it("propage les autres erreurs d'envoi", async () => {
    etat.env = { VAPID_PUBLIC_KEY: "publique", VAPID_PRIVATE_KEY: "privee" };
    const { creerEnvoyeurPush } = await charger();
    const envoyeur = creerEnvoyeurPush()!;
    etat.erreur = { statusCode: 500 };
    await expect(envoyeur.envoyer(abonnement, notification)).rejects.toEqual(
      expect.objectContaining({ statusCode: 500 }),
    );
  });
});