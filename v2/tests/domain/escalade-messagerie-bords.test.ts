import { describe, expect, it } from "vitest";
import {
  alertePremiereReponse,
  detecterMotCleUrgence,
  REGLES_ESCALADE_DEFAUT,
  type FilCandidatEscalade,
} from "@/domain/escalade-messagerie";

const base: FilCandidatEscalade = {
  id: "fil-1",
  tenantId: "t1",
  logementNom: null,
  voyageurNom: null,
  sujet: null,
  dernierMessageAt: null,
  createdAt: new Date("2026-01-01T10:00:00Z"),
};

describe("detecterMotCleUrgence — bords", () => {
  it("retourne null quand la liste de mots-clés est vide", () => {
    expect(detecterMotCleUrgence("Il y a une urgence", [])).toBeNull();
  });

  it("ignore un mot-clé vide dans la liste", () => {
    expect(detecterMotCleUrgence("Il y a une fuite", ["", "fuite"])).toBe(
      "fuite",
    );
  });
});

describe("alertePremiereReponse — bords", () => {
  const regles = {
    ...REGLES_ESCALADE_DEFAUT,
    delaiPremiereReponseMinutes: 60,
  };

  it("retombe sur la date de création quand aucun message n'existe", () => {
    const maintenant = new Date("2026-01-01T12:30:00Z");
    const alerte = alertePremiereReponse(base, regles, maintenant);
    expect(alerte?.severite).toBe("critique");
    expect(alerte?.details.ageMinutes).toBe(150);
  });

  it("utilise l'identifiant du fil quand ni voyageur ni sujet n'existent", () => {
    const maintenant = new Date("2026-01-01T11:05:00Z");
    const alerte = alertePremiereReponse(base, regles, maintenant);
    expect(alerte?.message).toContain("fil-1");
    expect(alerte?.message).not.toContain("(");
  });

  it("préfère le nom du voyageur au sujet", () => {
    const maintenant = new Date("2026-01-01T11:05:00Z");
    const alerte = alertePremiereReponse(
      { ...base, voyageurNom: "Alice", sujet: "Question" },
      regles,
      maintenant,
    );
    expect(alerte?.message).toContain("Alice");
  });

  it("affiche le logement quand il est connu", () => {
    const maintenant = new Date("2026-01-01T11:05:00Z");
    const alerte = alertePremiereReponse(
      { ...base, voyageurNom: "Alice", logementNom: "Studio A" },
      regles,
      maintenant,
    );
    expect(alerte?.message).toContain("(Studio A)");
  });
});
