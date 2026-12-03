import { describe, expect, it } from "vitest";
import {
  extensionPhoto,
  phasePhotoValide,
  photosAEvincer,
  quotaPhotosDepasse,
  validerPhoto,
} from "@/domain/photo-preuve";
import { ErreurMetier } from "@/domain/erreurs";

/**
 * Photos de preuve — validation et quota (couverture 100 %, FR-030).
 */

describe("phasePhotoValide", () => {
  it("reconnaît les phases connues", () => {
    expect(phasePhotoValide("avant")).toBe(true);
    expect(phasePhotoValide("apres")).toBe(true);
    expect(phasePhotoValide("pendant")).toBe(false);
  });
});

describe("extensionPhoto", () => {
  it("déduit l'extension du type MIME", () => {
    expect(extensionPhoto("image/png")).toBe("png");
    expect(extensionPhoto("image/webp")).toBe("webp");
    expect(extensionPhoto("image/jpeg")).toBe("jpg");
    expect(extensionPhoto("image/inconnu")).toBe("jpg");
  });
});

describe("validerPhoto — refus", () => {
  it("refuse un format non accepté", () => {
    expect(() =>
      validerPhoto({ contentType: "image/gif", taille: 100 }),
    ).toThrow(ErreurMetier);
  });

  it("refuse un fichier vide ou non entier", () => {
    expect(() => validerPhoto({ contentType: "image/png", taille: 0 })).toThrow(
      ErreurMetier,
    );
    expect(() =>
      validerPhoto({ contentType: "image/png", taille: 1.5 }),
    ).toThrow(ErreurMetier);
  });

  it("refuse un fichier trop gros", () => {
    expect(() =>
      validerPhoto({ contentType: "image/png", taille: 10 * 1024 * 1024 + 1 }),
    ).toThrow(ErreurMetier);
  });

  it("accepte une photo conforme", () => {
    expect(validerPhoto({ contentType: "image/webp", taille: 1024 })).toEqual({
      contentType: "image/webp",
      extension: "webp",
    });
  });
});

describe("quota et éviction", () => {
  it("détecte le dépassement de quota", () => {
    expect(quotaPhotosDepasse(90, 20, 100)).toBe(true);
    expect(quotaPhotosDepasse(80, 20, 100)).toBe(false);
  });

  it("évince du plus ancien au plus récent jusqu'à repasser sous le quota", () => {
    const photos = [
      { id: "a", tailleOctets: 40 },
      { id: "b", tailleOctets: 40 },
      { id: "c", tailleOctets: 10 },
    ];
    expect(photosAEvincer(photos, 30, 100)).toEqual(["a"]);
  });

  it("n'évince rien si le quota est déjà respecté", () => {
    expect(photosAEvincer([{ id: "a", tailleOctets: 10 }], 10, 100)).toEqual([]);
  });
});
