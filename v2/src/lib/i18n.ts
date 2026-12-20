/**
 * Façade i18n — spec 010.
 *
 * Les dictionnaires ne vivent plus ici : chaque locale a son fichier dans
 * `src/lib/i18n/catalogues/invite/`. Ce module ne garde que les projections
 * historiques utilisées par les surfaces publiques et voyageur, plus les cinq
 * codes staff encore servis par les dictionnaires non migrés.
 */
import { LOCALES, normaliserCode, type CodeLocale } from "@/domain/langue";
import {
  catalogueInvite,
  type CatalogueInvite,
} from "./i18n/catalogues/invite";
import { estPseudoLocale, PSEUDO_LOCALE } from "./i18n/pseudo-locale";

/**
 * Codes historiques staff : les cinq dictionnaires de `src/lib/i18n-*.ts` non
 * migrés. Ils restent la clé des `Record<Langue, …>` ; la surface staff
 * propose les 18 locales du registre, les autres repliant sur le français.
 */
export const LANGUES = ["fr", "en", "it", "es", "de"] as const satisfies readonly CodeLocale[];
export type Langue = (typeof LANGUES)[number];

/** Toutes les locales servies à l'espace voyageur et aux pages publiques. */
export const LANGUES_VOYAGEUR: readonly CodeLocale[] = LOCALES.filter(
  (locale) => locale.publie,
).map((locale) => locale.code);
export type LangueVoyageur = CodeLocale;

/** Section voyageur du catalogue invité. */
export type Traductions = CatalogueInvite["voyageur"];

/** Résout un code d'URL ou de formulaire vers une locale du registre. */
export function langueDepuisParam(valeur?: string | null): LangueVoyageur {
  // Recette uniquement : la pseudo-locale n'existe pas dans un build de production.
  if (import.meta.env.DEV && estPseudoLocale(valeur)) {
    return PSEUDO_LOCALE as unknown as LangueVoyageur;
  }
  return normaliserCode(valeur) ?? "fr";
}

/** Dictionnaire voyageur de la locale demandée, repli français. */
export function dictionnaire(langue: LangueVoyageur | string): Traductions {
  return catalogueInvite(langue).voyageur;
}
