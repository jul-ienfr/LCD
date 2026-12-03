import { describe, expect, it } from "vitest";
import {
  construireInvite,
  construireInviteFil,
  intentionValide,
  tonValide,
  type MessageHistoriqueAssistant,
} from "@/domain/assistant";

/**
 * Assistant — historique de fil et garde-fous (couverture 100 %, FR-030).
 */

const base = {
  intention: "arrivee" as const,
  ton: "neutre" as const,
  logement: "Loft Bastille",
  voyageur: "Camille",
  details: "Arrivée dès 14 h.",
};

describe("validations d'intention et de ton", () => {
  it("reconnaît les intentions connues uniquement", () => {
    expect(intentionValide("arrivee")).toBe(true);
    expect(intentionValide("avis")).toBe(true);
    expect(intentionValide("autre")).toBe(false);
    expect(intentionValide("")).toBe(false);
  });

  it("reconnaît les tons connus uniquement", () => {
    expect(tonValide("chaleureux")).toBe(true);
    expect(tonValide("concis")).toBe(true);
    expect(tonValide("familier")).toBe(false);
  });
});

describe("construireInvite — lignes facultatives", () => {
  it("omet les lignes voyageur et détails quand elles sont vides", () => {
    const invite = construireInvite({
      ...base,
      voyageur: "   ",
      details: "  ",
    });
    expect(invite).toContain("Logement : Loft Bastille.");
    expect(invite).not.toContain("Voyageur :");
    expect(invite).not.toContain("Éléments à intégrer");
  });
});

describe("construireInviteFil", () => {
  it("renvoie l'invite de base sans historique exploitable", () => {
    const sansHistorique = construireInviteFil({ ...base, historique: [] });
    expect(sansHistorique).toBe(construireInvite(base));

    const historiqueVide: MessageHistoriqueAssistant[] = [
      { sens: "entrant", contenu: "   " },
      { sens: "sortant", contenu: "\n\t" },
    ];
    expect(construireInviteFil({ ...base, historique: historiqueVide })).toBe(
      construireInvite(base),
    );
  });

  it("masque les codes, nettoie les espaces et identifie les auteurs", () => {
    const historique: MessageHistoriqueAssistant[] = [
      { sens: "entrant", contenu: "Le code est 4821, merci." },
      { sens: "sortant", contenu: "Bonjour,\n\nbienvenue   Camille." },
    ];
    const invite = construireInviteFil({ ...base, historique });
    expect(invite).toContain("Historique récent du fil :");
    expect(invite).toContain("Voyageur : Le code est [code masqué], merci.");
    expect(invite).toContain("Hôte : Bonjour, bienvenue Camille.");
    expect(invite).toContain(
      "Réponds au dernier message du voyageur en tenant compte de cet historique.",
    );
    expect(invite).not.toContain("4821");
  });

  it("borne l'historique à six messages et tronque les contenus longs", () => {
    const historique: MessageHistoriqueAssistant[] = Array.from(
      { length: 8 },
      (_, index) => ({
        sens: index % 2 === 0 ? ("entrant" as const) : ("sortant" as const),
        contenu: `${index}-${"a".repeat(500)}`,
      }),
    );
    const invite = construireInviteFil({ ...base, historique });
    const lignesHistorique = invite
      .split("\n")
      .slice(invite.split("\n").indexOf("Historique récent du fil :") + 1);
    const auteurs = lignesHistorique.filter(
      (ligne) => ligne.startsWith("Voyageur : ") || ligne.startsWith("Hôte : "),
    );
    expect(auteurs).toHaveLength(6);
    expect(auteurs[0]).toMatch(/^Voyageur : 2-/);
    expect(auteurs[5]).toMatch(/^Hôte : 7-/);
    for (const ligne of auteurs) {
      expect(ligne.length).toBeLessThanOrEqual("Voyageur : ".length + 400);
    }
  });
});
