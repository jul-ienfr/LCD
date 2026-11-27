import { describe, expect, it } from "vitest";
import {
  alerteMotCleUrgence,
  alertePremiereReponse,
  detecterMotCleUrgence,
  normaliserTexteEscalade,
  REGLES_ESCALADE_DEFAUT,
} from "@/domain/escalade-messagerie";

describe("normaliserTexteEscalade", () => {
  it("minuscule, retire les accents et compacte les espaces", () => {
    expect(normaliserTexteEscalade("  Urgénce   FUITE ")).toBe("urgence fuite");
  });
});

describe("detecterMotCleUrgence", () => {
  it("détecte un mot-clé insensible à la casse et aux accents", () => {
    expect(detecterMotCleUrgence("Il y a une URGENCE !", ["urgence"])).toBe("urgence");
  });

  it("respecte les frontières de mot (pas de faux positif)", () => {
    expect(detecterMotCleUrgence("J'ai lu un magazine", ["gaz"])).toBeNull();
  });

  it("détecte un mot-clé en milieu de phrase", () => {
    expect(detecterMotCleUrgence("Bonjour, il y a une fuite d'eau", ["fuite"])).toBe(
      "fuite",
    );
  });

  it("retourne null sans mot-clé", () => {
    expect(detecterMotCleUrgence("Bonjour, tout va bien", ["urgence", "fuite"])).toBeNull();
  });
});

describe("alertePremiereReponse", () => {
  const base = {
    id: "fil-1",
    tenantId: "t1",
    logementNom: "Studio A",
    voyageurNom: "Alice",
    sujet: "Question",
    dernierMessageAt: new Date("2026-01-01T10:00:00Z"),
    createdAt: new Date("2026-01-01T10:00:00Z"),
  };

  it("n'alerte pas avant le seuil", () => {
    const maintenant = new Date("2026-01-01T10:30:00Z");
    expect(
      alertePremiereReponse(base, { ...REGLES_ESCALADE_DEFAUT, delaiPremiereReponseMinutes: 60 }, maintenant),
    ).toBeNull();
  });

  it("alerte en warning après le seuil", () => {
    const maintenant = new Date("2026-01-01T11:05:00Z");
    const alerte = alertePremiereReponse(
      base,
      { ...REGLES_ESCALADE_DEFAUT, delaiPremiereReponseMinutes: 60 },
      maintenant,
    );
    expect(alerte).not.toBeNull();
    expect(alerte?.severite).toBe("avertissement");
    expect(alerte?.cle).toBe("escalade:reponse:t1:fil-1");
    expect(alerte?.details.type).toBe("premiere_reponse");
  });

  it("passe en critical au-delà de 2x le seuil", () => {
    const maintenant = new Date("2026-01-01T12:30:00Z");
    const alerte = alertePremiereReponse(
      base,
      { ...REGLES_ESCALADE_DEFAUT, delaiPremiereReponseMinutes: 60 },
      maintenant,
    );
    expect(alerte?.severite).toBe("critique");
  });

  it("respecte la désactivation (0)", () => {
    const maintenant = new Date("2026-01-02T10:00:00Z");
    expect(
      alertePremiereReponse(base, { ...REGLES_ESCALADE_DEFAUT, delaiPremiereReponseMinutes: 0 }, maintenant),
    ).toBeNull();
  });
});

describe("alerteMotCleUrgence", () => {
  it("retourne une alerte critique avec le mot-clé détecté", () => {
    const alerte = alerteMotCleUrgence(
      {
        id: "msg-1",
        filId: "fil-1",
        tenantId: "t1",
        contenu: "Il y a une fuite d'eau dans la cuisine",
        createdAt: new Date(),
      },
      REGLES_ESCALADE_DEFAUT,
    );
    expect(alerte).not.toBeNull();
    expect(alerte?.severite).toBe("critique");
    expect(alerte?.cle).toBe("escalade:urgence:t1:fil-1:msg-1");
    expect(alerte?.details.motCle).toBe("fuite");
  });

  it("retourne null si aucun mot-clé", () => {
    expect(
      alerteMotCleUrgence(
        {
          id: "msg-1",
          filId: "fil-1",
          tenantId: "t1",
          contenu: "Bonjour, à quelle heure est l'arrivée ?",
          createdAt: new Date(),
        },
        REGLES_ESCALADE_DEFAUT,
      ),
    ).toBeNull();
  });
});