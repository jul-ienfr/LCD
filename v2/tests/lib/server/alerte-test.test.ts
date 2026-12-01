/**
 * Canal d'alerte d'exploitation — message de test (spec 006, FR-003, T-11).
 *
 * Le canal est l'email SMTP existant. Le test de liaison doit être honnête :
 * sans configuration il dit « non envoyé » avec la raison, un échec SMTP est
 * remonté (jamais avalé), et un envoi réussi est tracé.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({
  envoye: [] as { to: string; subject: string; text: string }[],
  echec: null as Error | null,
  env: { ALERTE_EMAIL: "", EMAIL_ENABLED: true } as {
    ALERTE_EMAIL: string;
    EMAIL_ENABLED: boolean;
  },
  logs: [] as { message: string; contexte?: Record<string, unknown> }[],
  erreurs: [] as { message: string }[],
}));

vi.mock("@/lib/env", () => ({
  get env() {
    return etat.env;
  },
}));

vi.mock("@/infrastructure/db/client", () => ({ db: {} }));

vi.mock("@/infrastructure/adapters/email-smtp", () => ({
  creerEmailSmtp: () => ({
    async envoyer(message: { to: string; subject: string; text: string }) {
      if (etat.echec) throw etat.echec;
      etat.envoye.push(message);
    },
  }),
}));

vi.mock("@/lib/logger", () => ({
  logInfo: (message: string, contexte?: Record<string, unknown>) => {
    etat.logs.push({ message, contexte });
  },
  logErreur: (message: string) => {
    etat.erreurs.push({ message });
  },
}));

import { envoyerAlerteTest } from "@/lib/server/alertes-exploitation";

beforeEach(() => {
  etat.envoye.length = 0;
  etat.echec = null;
  etat.logs.length = 0;
  etat.erreurs.length = 0;
  etat.env = { ALERTE_EMAIL: "exploitation@example.test", EMAIL_ENABLED: true };
});

describe("message de test du canal d'alerte (FR-003)", () => {
  it("envoie un message explicite au destinataire configuré", async () => {
    const resultat = await envoyerAlerteTest();

    expect(resultat).toEqual({ envoye: true });
    expect(etat.envoye).toHaveLength(1);
    expect(etat.envoye[0]?.to).toBe("exploitation@example.test");
    expect(etat.envoye[0]?.subject).toContain("test");
    expect(etat.envoye[0]?.text).toContain("Aucune action n'est requise.");
    expect(etat.logs[0]?.message).toBe("alerte.test.envoye");
  });

  it("sans destinataire, ne prétend pas avoir envoyé", async () => {
    etat.env = { ALERTE_EMAIL: "", EMAIL_ENABLED: true };

    const resultat = await envoyerAlerteTest();

    expect(resultat).toEqual({ envoye: false, raison: "canal non configuré" });
    expect(etat.envoye).toHaveLength(0);
  });

  it("email désactivé : le canal n'est pas considéré comme configuré", async () => {
    etat.env = { ALERTE_EMAIL: "exploitation@example.test", EMAIL_ENABLED: false };

    const resultat = await envoyerAlerteTest();

    expect(resultat.envoye).toBe(false);
    expect(resultat.raison).toBe("canal non configuré");
  });

  it("un échec SMTP est remonté avec son message, jamais silencieux", async () => {
    etat.echec = new Error("535 authentification refusée");

    const resultat = await envoyerAlerteTest();

    expect(resultat).toEqual({
      envoye: false,
      raison: "535 authentification refusée",
    });
    expect(etat.erreurs[0]?.message).toBe("alerte.test.echec");
  });
});
