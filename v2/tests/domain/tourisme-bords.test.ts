import { describe, expect, it } from "vitest";
import { ErreurMetier } from "@/domain/erreurs";
import { filtrerLieux, validerLieu, type LieuTourisme } from "@/domain/tourisme";

describe("validerLieu — bords", () => {
  it("refuse un slug invalide", () => {
    expect(() =>
      validerLieu({ slug: "A", nom: "Plage", categorie: "plage", lien: null }),
    ).toThrow(/Identifiant invalide/);
  });

  it("refuse une catégorie inconnue", () => {
    expect(() =>
      validerLieu({
        slug: "plage-du-port",
        nom: "Plage",
        categorie: "inconnue",
        lien: null,
      }),
    ).toThrow(/Catégorie inconnue/);
  });

  it("accepte un lieu sans lien et refuse un lien relatif", () => {
    expect(() =>
      validerLieu({
        slug: "plage-du-port",
        nom: "Plage",
        categorie: "plage",
        lien: null,
      }),
    ).not.toThrow();
    expect(() =>
      validerLieu({
        slug: "plage-du-port",
        nom: "Plage",
        categorie: "plage",
        lien: "/plage",
      }),
    ).toThrow(ErreurMetier);
  });
});

function lieu(partiel: Partial<LieuTourisme>): LieuTourisme {
  return {
    id: "l1",
    tenantId: "t1",
    logementId: null,
    slug: "plage-du-port",
    nom: "Plage du port",
    categorie: "plage",
    commune: null,
    acces: null,
    prixIndicatif: null,
    lien: null,
    mode: null,
    extraId: null,
    actif: true,
    ...partiel,
  };
}

describe("filtrerLieux — bords", () => {
  it("retourne une copie quand aucune catégorie n'est demandée", () => {
    const lieux = [lieu({})];
    const filtres = filtrerLieux(lieux);
    expect(filtres).toEqual(lieux);
    expect(filtres).not.toBe(lieux);
  });

  it("retourne une liste vide pour une catégorie inconnue", () => {
    expect(filtrerLieux([lieu({})], "inconnue")).toEqual([]);
  });

  it("filtre sur une catégorie connue", () => {
    const filtres = filtrerLieux(
      [lieu({ id: "a", categorie: "plage" }), lieu({ id: "b", categorie: "resto" })],
      "resto",
    );
    expect(filtres.map((entree) => entree.id)).toEqual(["b"]);
  });
});
