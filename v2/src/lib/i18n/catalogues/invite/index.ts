/**
 * Catalogues invité — une locale = un fichier (spec 010).
 *
 * `fr.ts` est la source de vérité des clés ; les autres locales sont typées
 * sur sa forme élargie. Ajouter une langue = déposer `<code>.ts` et l'ajouter
 * à `CATALOGUES_INVITE`, sans toucher aux écrans.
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

/** Élargit les littéraux d'un catalogue en `string` / `string[]`. */
type Largir<T> = T extends string
  ? string
  : T extends readonly (infer U)[]
    ? readonly Largir<U>[]
    : T extends object
      ? { -readonly [K in keyof T]: Largir<T[K]> }
      : T;

export { fr };

export type CatalogueInvite = Largir<typeof fr>;

/**
 * Une locale peut être partielle : une section ajoutée à `fr` (les e-mails
 * par exemple) n'oblige pas à bloquer le typage de toutes les autres. La
 * fusion ci-dessous garantit le repli français à l'exécution.
 */
type ProfondPartiel<T> = T extends readonly (infer U)[]
  ? readonly ProfondPartiel<U>[]
  : T extends object
    ? { [K in keyof T]?: ProfondPartiel<T[K]> }
    : T;

export type CatalogueInvitePartiel = ProfondPartiel<CatalogueInvite>;

export const CATALOGUES_INVITE: Record<string, CatalogueInvitePartiel> = {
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

/**
 * Fusionne une section locale avec la section française : les clés absentes
 * gardent le français, les objets d'un niveau (statuts, e-mails) sont fusionnés.
 */
export function fusionnerSections<T>(base: T, local: unknown): T {
  if (!local || typeof local !== "object") return base;
  const sortie: Record<string, unknown> = {
    ...(base as Record<string, unknown>),
  };
  for (const [cle, valeur] of Object.entries(local as Record<string, unknown>)) {
    const existante = sortie[cle];
    if (
      valeur && typeof valeur === "object" && !Array.isArray(valeur) &&
      existante && typeof existante === "object" && !Array.isArray(existante)
    ) {
      sortie[cle] = {
        ...(existante as Record<string, unknown>),
        ...(valeur as Record<string, unknown>),
      };
    } else if (valeur !== undefined) {
      sortie[cle] = valeur;
    }
  }
  return sortie as T;
}

const fusions = new Map<string, CatalogueInvite>();

export function catalogueInvite(code: string | null | undefined): CatalogueInvite {
  if (import.meta.env.DEV && estPseudoLocale(code)) {
    return pseudoLocaliserArbre(fr);
  }
  if (!code || code === "fr" || !CATALOGUES_INVITE[code]) {
    return fr as CatalogueInvite;
  }
  const cache = fusions.get(code);
  if (cache) return cache;
  const fusion = fusionnerSections(
    fr as CatalogueInvite,
    CATALOGUES_INVITE[code],
  );
  fusions.set(code, fusion);
  return fusion;
}

/** Vrai si la locale a un catalogue invité dédié (pas un repli). */
export function aCatalogueInvite(code: string | null | undefined): boolean {
  return Boolean(code && CATALOGUES_INVITE[code]);
}
