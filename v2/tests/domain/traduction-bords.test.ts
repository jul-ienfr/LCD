import { describe, expect, it } from "vitest";
import {
  construireInviteTraduction,
  nomLangue,
  verifierTraduction,
} from "@/domain/traduction";

describe("traduction — bords", () => {
  it("donne le nom de chaque langue", () => {
    expect(nomLangue("fr")).toBe("français");
    expect(nomLangue("en")).toBe("anglais");
    expect(nomLangue("es")).toBe("espagnol");
    expect(nomLangue("it")).toBe("italien");
    expect(nomLangue("de")).toBe("allemand");
    expect(nomLangue("nl")).toBe("néerlandais");
  });

  it("utilise l'article défini pour le néerlandais et l'article contracté sinon", () => {
    expect(
      construireInviteTraduction({ texte: "Bonjour", de: "nl", vers: "fr" }),
    ).toContain("du néerlandais vers le français");
    expect(
      construireInviteTraduction({ texte: "Bonjour", de: "en", vers: "es" }),
    ).toContain("de l’anglais vers l’espagnol");
  });

  it("signale une traduction trop longue", () => {
    expect(
      verifierTraduction("a".repeat(4_001)),
    ).toContain("La traduction dépasse 4000 caractères.");
  });

  it("ne signale rien pour une traduction valide", () => {
    expect(verifierTraduction("Bienvenue")).toEqual([]);
  });
});
