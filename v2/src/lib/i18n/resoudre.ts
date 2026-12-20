/**
 * Résolution de langue — spec 010, FR-008.
 *
 * Ordre : `?lang=` valide → cookie `lcd_langue` → `Accept-Language` → `fr`.
 * Aucune dépendance SvelteKit : les appelants passent les valeurs brutes.
 */
import {
  depuisAcceptLanguage,
  normaliserCode,
  type CodeLocale,
} from "@/domain/langue";

export const LANGUE_DEFAUT: CodeLocale = "fr";
export const COOKIE_LANGUE = "lcd_langue";

export interface EntreesLangue {
  /** Paramètre `?lang=` brut. */
  parametre?: string | null;
  /** Cookie `lcd_langue` brut. */
  cookie?: string | null;
  /** En-tête `Accept-Language` brut. */
  acceptLanguage?: string | null;
  /** Langues servies par la surface concernée. */
  disponibles: readonly CodeLocale[];
}

/**
 * Retourne la langue à servir, en garantissant qu'elle appartient à
 * `disponibles`. `?lang=` et le cookie ne sont retenus que s'ils sont servis ;
 * un code inconnu retombe sur `Accept-Language`, puis sur le français.
 */
export function resoudreLangue(entrees: EntreesLangue): CodeLocale {
  const { parametre, cookie, acceptLanguage, disponibles } = entrees;
  const defaut = disponibles.includes(LANGUE_DEFAUT)
    ? LANGUE_DEFAUT
    : (disponibles[0] ?? LANGUE_DEFAUT);

  const depuisParametre = normaliserCode(parametre);
  if (depuisParametre && disponibles.includes(depuisParametre)) return depuisParametre;

  const depuisCookie = normaliserCode(cookie);
  if (depuisCookie && disponibles.includes(depuisCookie)) return depuisCookie;

  const depuisEntete = depuisAcceptLanguage(acceptLanguage, disponibles);
  if (depuisEntete && disponibles.includes(depuisEntete)) return depuisEntete;

  return defaut;
}
