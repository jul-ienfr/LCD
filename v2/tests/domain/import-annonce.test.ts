import { describe, expect, it } from "vitest";
import {
  codeDepuisTitre,
  detecterSource,
  domaineImportable,
  extraireAnnonce,
} from "@/domain/import-annonce";

describe("import d'annonce — domaine", () => {
  it("détecte la source d'après le domaine", () => {
    expect(detecterSource("https://www.airbnb.fr/rooms/123")).toBe("airbnb");
    expect(detecterSource("https://www.booking.com/hotel/fr/x.html")).toBe("booking");
    expect(detecterSource("https://www.abritel.fr/location/123")).toBe("abritel");
    expect(detecterSource("https://mon-site.fr/annonce")).toBe("site");
    expect(detecterSource(null)).toBe("autre");
  });

  it("refuse les domaines dont les CGU interdisent l'extraction", () => {
    expect(domaineImportable("https://www.airbnb.fr/rooms/123")).toBe(false);
    expect(domaineImportable("https://www.booking.com/hotel/fr/x.html")).toBe(false);
    expect(domaineImportable("https://mon-site.fr/annonce")).toBe(true);
    expect(domaineImportable("ftp://mon-site.fr/annonce")).toBe(false);
    expect(domaineImportable("pas une url")).toBe(false);
  });

  it("extrait titre, description, adresse et équipements d'un texte", () => {
    const brouillon = extraireAnnonce(
      `Villa des Algues
Appartement lumineux face à la mer, 2 chambres, cuisine équipée, wifi et parking.
12 rue des Lilas, 17000 La Rochelle
Terrasse avec barbecue, lave-linge.`,
      null,
    );
    expect(brouillon.titre).toBe("Villa des Algues");
    expect(brouillon.description).toContain("Appartement lumineux");
    expect(brouillon.adresse).toBe("12 rue des Lilas, 17000 La Rochelle");
    expect(brouillon.equipements).toEqual(
      expect.arrayContaining(["wifi", "parking", "cuisine", "terrasse", "barbecue", "lave-linge"]),
    );
    expect(brouillon.champsManquants).toContain("photos");
  });

  it("lit un HTML public : titre, texte et photos", () => {
    const brouillon = extraireAnnonce(
      `<html><head><title>Studio Gare</title></head><body>
       <p>Petit studio proche de la gare, wifi.</p>
       <p>3 avenue de la Gare, 75010 Paris</p>
       <img src="https://exemple.fr/p1.jpg"><img src="https://exemple.fr/p2.jpg">
      </body></html>`,
      "https://exemple.fr/annonce",
    );
    expect(brouillon.titre).toBe("Studio Gare");
    expect(brouillon.description).toContain("Petit studio");
    expect(brouillon.photos).toEqual([
      "https://exemple.fr/p1.jpg",
      "https://exemple.fr/p2.jpg",
    ]);
    expect(brouillon.source).toBe("site");
  });

  it("liste les champs manquants sans rien inventer", () => {
    const brouillon = extraireAnnonce("Un logement sympa.");
    expect(brouillon.adresse).toBeNull();
    expect(brouillon.photos).toEqual([]);
    expect(brouillon.champsManquants).toEqual(
      expect.arrayContaining(["adresse", "équipements", "photos"]),
    );
  });

  it("dérive un code logement stable et valide", () => {
    expect(codeDepuisTitre("Villa des Algues")).toBe("villa-des-algues");
    expect(codeDepuisTitre("Été à l'île — 2 chambres")).toBe("ete-a-l-ile-2-chambres");
    expect(codeDepuisTitre("")).toBe("logement");
    const long = codeDepuisTitre("Un titre vraiment très très long pour un logement");
    expect(long.length).toBeLessThanOrEqual(32);
    expect(long).toMatch(/^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/);
  });

  it("classe en autre un lien illisible ou sans domaine", () => {
    expect(detecterSource("pas une url")).toBe("autre");
    expect(detecterSource("file:///tmp/annonce.html")).toBe("autre");
  });

  it("décode les entités numériques du HTML", () => {
    const brouillon = extraireAnnonce(
      `<html><head><title>Caf&#233; des Arts</title></head><body>
       <p>Un lieu sympa avec wifi et terrasse, proche du port.</p>
      </body></html>`,
    );
    expect(brouillon.titre).toBe("Café des Arts");
  });

  it("signale titre, adresse et photos manquants sur un texte trop court", () => {
    const brouillon = extraireAnnonce("a");
    expect(brouillon.titre).toBeNull();
    expect(brouillon.champsManquants).toEqual(
      expect.arrayContaining(["titre", "adresse", "photos"]),
    );
  });
});

describe("HTML sans titre exploitable", () => {
  it("lit un HTML sans titre et un titre trop court", () => {
    const sansTitre = extraireAnnonce(
      "<html><body><p>Un appartement avec wifi et terrasse à La Rochelle.</p></body></html>",
    );
    expect(sansTitre.titre).toBe("Un appartement avec wifi et terrasse à La Rochelle.");

    const court = extraireAnnonce(
      "<html><head><title>a</title></head><body><p>Un logement avec wifi et terrasse.</p></body></html>",
    );
    expect(court.titre).not.toBe("a");
  });

  it("accepte un suffixe de code court", () => {
    const code = codeDepuisTitre("Villa des Algues", "l1");
    expect(code).toContain("l1");
    expect(code.length).toBeLessThanOrEqual(32);
  });
});
