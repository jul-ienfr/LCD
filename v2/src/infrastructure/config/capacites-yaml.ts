/**
 * Chargement du modèle `capacites.yaml` (spec 008, T008 / D6).
 *
 * Le domaine `capacites.ts` ne sait pas lire un fichier : il valide. Ici on
 * traduit le YAML versionné (clés `delai_s`, `fenetre_s`) vers le type
 * `DefinitionCapacite`, puis on laisse `chargerCapacites()` refuser tout ce
 * qui ressemble à un `entity_id` ou à un service libre.
 *
 * Une capacité ajoutée dans le fichier ne demande AUCUNE modification du code
 * applicatif (SC-008) : c'est le moteur qui la lit.
 */

import { readFileSync } from "node:fs";
import { parse } from "yaml";

import {
  CAPACITES_PAR_DEFAUT,
  chargerCapacites,
  type DefinitionCapacite,
} from "@/domain/ha/capacites";
import { ErreurMetier } from "@/domain/erreurs";

function objet(valeur: unknown, champ: string): Record<string, unknown> {
  if (typeof valeur !== "object" || valeur === null || Array.isArray(valeur)) {
    throw new ErreurMetier(
      "CAPACITE_INVALIDE",
      `capacites.yaml : « ${champ} » doit être un objet.`,
    );
  }
  return valeur as Record<string, unknown>;
}

function nombre(valeur: unknown, champ: string): number | undefined {
  if (valeur === undefined || valeur === null) return undefined;
  if (typeof valeur !== "number" || !Number.isFinite(valeur)) {
    throw new ErreurMetier(
      "CAPACITE_INVALIDE",
      `capacites.yaml : « ${champ} » doit être un nombre.`,
    );
  }
  return valeur;
}

function convertirUne(
  cle: string,
  valeur: unknown,
): DefinitionCapacite {
  const brut = objet(valeur, cle);
  const bornesBrutes =
    brut.bornes === undefined ? undefined : objet(brut.bornes, `${cle}.bornes`);
  const verificationBrute =
    brut.verification === undefined
      ? undefined
      : objet(brut.verification, `${cle}.verification`);
  const quotaBrut =
    brut.quota === undefined ? undefined : objet(brut.quota, `${cle}.quota`);

  const definition: DefinitionCapacite = {
    domaine: String(brut.domaine ?? ""),
    service: String(brut.service ?? ""),
    type: brut.type as DefinitionCapacite["type"],
    ...(brut.attribut !== undefined ? { attribut: String(brut.attribut) } : {}),
    ...(Array.isArray(brut.choix)
      ? { choix: brut.choix.map((valeur) => String(valeur)) }
      : {}),
    ...(bornesBrutes
      ? {
          bornes: {
            ...(nombre(bornesBrutes.min, `${cle}.bornes.min`) !== undefined
              ? { min: nombre(bornesBrutes.min, `${cle}.bornes.min`) }
              : {}),
            ...(nombre(bornesBrutes.max, `${cle}.bornes.max`) !== undefined
              ? { max: nombre(bornesBrutes.max, `${cle}.bornes.max`) }
              : {}),
            ...(nombre(bornesBrutes.pas, `${cle}.bornes.pas`) !== undefined
              ? { pas: nombre(bornesBrutes.pas, `${cle}.bornes.pas`) }
              : {}),
          },
        }
      : {}),
    ...(verificationBrute
      ? {
          verification: {
            lecture: String(verificationBrute.lecture ?? "state"),
            ...(nombre(verificationBrute.tolerance, `${cle}.verification.tolerance`) !==
            undefined
              ? {
                  tolerance: nombre(
                    verificationBrute.tolerance,
                    `${cle}.verification.tolerance`,
                  ),
                }
              : {}),
            ...(nombre(verificationBrute.delai_s, `${cle}.verification.delai_s`) !==
            undefined
              ? {
                  delaiS: nombre(
                    verificationBrute.delai_s,
                    `${cle}.verification.delai_s`,
                  ),
                }
              : {}),
          },
        }
      : {}),
    ...(quotaBrut
      ? {
          quota: {
            max: nombre(quotaBrut.max, `${cle}.quota.max`) ?? 0,
            fenetreS:
              nombre(quotaBrut.fenetre_s, `${cle}.quota.fenetre_s`) ?? 0,
          },
        }
      : {}),
    ...(brut.niveau !== undefined
      ? { niveau: brut.niveau as DefinitionCapacite["niveau"] }
      : {}),
  };
  return definition;
}

/** Traduit un document YAML déjà parsé en définitions validées. */
export function capacitesDepuisYaml(
  document: unknown,
): ReadonlyMap<string, DefinitionCapacite> {
  const brut = objet(document, "racine");
  const definitions: Record<string, DefinitionCapacite> = {};
  for (const [cle, valeur] of Object.entries(brut)) {
    definitions[cle] = convertirUne(cle, valeur);
  }
  return chargerCapacites(definitions);
}

/** Lit un fichier `capacites.yaml` et en rend la carte validée. */
export function capacitesDepuisFichier(
  chemin: string,
): ReadonlyMap<string, DefinitionCapacite> {
  return capacitesDepuisYaml(parse(readFileSync(chemin, "utf8")));
}

/**
 * Capacités du serveur : le fichier s'il est configuré, sinon les défauts.
 * Le fichier REMPLACE les défauts, il ne les complète pas : une liste locale
 * incomplète doit refuser ce qu'elle ne déclare pas, pas hériter en silence.
 */
export function capacitesServeurDepuisEnv(chemin?: string): ReadonlyMap<string, DefinitionCapacite> {
  const fichier = chemin?.trim();
  if (fichier) return capacitesDepuisFichier(fichier);
  return chargerCapacites(CAPACITES_PAR_DEFAUT);
}
