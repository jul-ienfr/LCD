/**
 * Modèle `capacites.yaml` (spec 008, T008 / SC-008).
 *
 * Deux garanties :
 *  - le modèle livré est EXACTEMENT le jeu par défaut du domaine (aucune
 *    divergence silencieuse entre la donnée et le code) ;
 *  - une capacité ajoutée dans le YAML est chargée sans toucher au code
 *    applicatif — et un `domaine.service` libre reste refusé.
 */

import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import { CAPACITES_PAR_DEFAUT } from "@/domain/ha/capacites";
import { ErreurMetier } from "@/domain/erreurs";
import {
  capacitesDepuisFichier,
  capacitesDepuisYaml,
  capacitesServeurDepuisEnv,
} from "@/infrastructure/config/capacites-yaml";

const MODELE = fileURLToPath(
  new URL("../../../config/capacites.yaml", import.meta.url),
);

describe("capacites.yaml", () => {
  it("le modèle livré est identique aux défauts du domaine", () => {
    expect(Object.fromEntries(capacitesDepuisFichier(MODELE))).toEqual(
      CAPACITES_PAR_DEFAUT,
    );
  });

  it("charge une capacité ajoutée sans modification du code", () => {
    const document = parse(`
volets:
  domaine: cover
  service: set_cover_position
  type: nombre
  bornes: { min: 0, max: 100 }
  verification: { lecture: current_position, tolerance: 1, delai_s: 5 }
  quota: { max: 20, fenetre_s: 3600 }
  niveau: action
`);
    const capacites = capacitesDepuisYaml(document);
    expect(capacites.get("volets")).toMatchObject({
      domaine: "cover",
      service: "set_cover_position",
      type: "nombre",
      bornes: { min: 0, max: 100 },
      verification: { lecture: "current_position", tolerance: 1, delaiS: 5 },
      quota: { max: 20, fenetreS: 3600 },
    });
  });

  it("refuse un domaine qui ressemblerait à un entity_id", () => {
    const document = parse(`
faille:
  domaine: climate.salon
  service: set_temperature
  type: nombre
`);
    expect(() => capacitesDepuisYaml(document)).toThrow(ErreurMetier);
  });

  it("refuse un service libre et un type inconnu", () => {
    const serviceLibre = parse(`
faille:
  domaine: climate
  service: climate.set_temperature
  type: nombre
`);
    expect(() => capacitesDepuisYaml(serviceLibre)).toThrow(ErreurMetier);

    const typeInconnu = parse(`
faille:
  domaine: climate
  service: set_temperature
  type: magie
`);
    expect(() => capacitesDepuisYaml(typeInconnu)).toThrow(ErreurMetier);

    const niveauInconnu = parse(`
faille:
  domaine: climate
  service: set_temperature
  type: nombre
  niveau: root
`);
    expect(() => capacitesDepuisYaml(niveauInconnu)).toThrow(ErreurMetier);
  });

  it("sans chemin configuré, les défauts s'appliquent", () => {
    expect(Object.fromEntries(capacitesServeurDepuisEnv(undefined))).toEqual(
      CAPACITES_PAR_DEFAUT,
    );
    expect(Object.fromEntries(capacitesServeurDepuisEnv(""))).toEqual(
      CAPACITES_PAR_DEFAUT,
    );
  });

  it("avec un chemin configuré, le fichier REMPLACE les défauts", () => {
    const capacites = capacitesServeurDepuisEnv(MODELE);
    expect(capacites.size).toBe(Object.keys(CAPACITES_PAR_DEFAUT).length);
    expect(capacites.has("consigne_clim")).toBe(true);
  });
});
