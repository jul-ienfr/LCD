/**
 * Catalogues staff — une locale = un fichier (spec 010).
 *
 * Toutes les locales sont chargées côté serveur ; les pages reçoivent leurs
 * libellés par `data.t`. Aucun catalogue n'est importé par un `.svelte`.
 */
import { fr } from "./fr";
import { en } from "./en";
import { es } from "./es";
import { it } from "./it";
import { de } from "./de";
import { nl } from "./nl";
import { pt } from "./pt";
import { pl } from "./pl";
import { ru } from "./ru";
import { zhCN } from "./zh-CN";
import { ja } from "./ja";
import { ar } from "./ar";
import { uk } from "./uk";
import { ro } from "./ro";
import { hi } from "./hi";
import { bn } from "./bn";
import { id } from "./id";
import { ur } from "./ur";
import {
  estPseudoLocale,
  pseudoLocaliserArbre,
} from "../../pseudo-locale";

/** Élargit les littéraux en gardant les signatures de fonctions. */
type Largir<T> = T extends (...args: infer A) => infer R
  ? (...args: A) => R
  : T extends string
    ? string
    : T extends readonly (infer U)[]
      ? readonly Largir<U>[]
      : T extends object
        ? { -readonly [K in keyof T]: Largir<T[K]> }
        : T;

type ProfondPartiel<T> = T extends (...args: never[]) => unknown
  ? T
  : T extends object
    ? { [K in keyof T]?: ProfondPartiel<T[K]> }
    : T;

export type CatalogueStaff = Largir<typeof fr>;
export type CatalogueStaffPartiel = ProfondPartiel<CatalogueStaff>;
export type SectionStaff = keyof CatalogueStaff;

/**
 * Table de libellés (statut, rôle, motif…) lue par une clé venue de la base,
 * pas par une propriété littérale : elle s'indexe par toute chaîne.
 */
export type TableLibelles<T> = T & Record<string, string>;

const SERVEUR: Record<string, CatalogueStaffPartiel> = {
  fr,
  en,
  es,
  it,
  de,
  nl,
  pt,
  pl,
  ru,
  "zh-CN": zhCN,
  ja,
  ar,
  uk,
  ro,
  hi,
  bn,
  id,
  ur,
};

export function catalogueStaff(code: string | null | undefined): CatalogueStaffPartiel {
  if (import.meta.env.DEV && estPseudoLocale(code)) {
    return pseudoLocaliserArbre(fr) as CatalogueStaffPartiel;
  }
  return (code && SERVEUR[code]) || (fr as CatalogueStaffPartiel);
}

export function aCatalogueStaff(code: string | null | undefined): boolean {
  return Boolean(code && SERVEUR[code]);
}

/**
 * Fusionne une section partielle avec la section française : les clés absentes
 * gardent le français, les objets d'un niveau (statuts, rôles) sont fusionnés.
 */
export function fusionnerSections<T>(base: T, local: unknown): T {
  if (!local || typeof local !== "object") return base;
  const sortie: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [cle, valeur] of Object.entries(local as Record<string, unknown>)) {
    const existante = sortie[cle];
    if (
      valeur && typeof valeur === "object" && !Array.isArray(valeur) &&
      existante && typeof existante === "object" && !Array.isArray(existante)
    ) {
      sortie[cle] = { ...(existante as Record<string, unknown>), ...(valeur as Record<string, unknown>) };
    } else if (valeur !== undefined) {
      sortie[cle] = valeur;
    }
  }
  return sortie as T;
}

/** Nombre de feuilles texte d'un catalogue (les fonctions sont converties). */
function compterFeuilles(valeur: unknown): number {
  if (typeof valeur === "string") return 1;
  if (Array.isArray(valeur)) return valeur.reduce((total, v) => total + compterFeuilles(v), 0);
  if (valeur && typeof valeur === "object") {
    return Object.values(valeur).reduce((total, v) => total + compterFeuilles(v), 0);
  }
  return 0;
}

/** Couverture d'une locale staff, en pourcentage des clés françaises. */
export function couvertureStaff(code: string | null | undefined): number {
  const reference = compterFeuilles(fr);
  if (!reference) return 0;
  const locale = code && SERVEUR[code];
  if (!locale) return 0;
  return Math.round((compterFeuilles(locale) / reference) * 100);
}
