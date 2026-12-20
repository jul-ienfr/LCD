/**
 * URL canonique et alternates de langue (spec 010, T072).
 *
 * Une page publique est canonique sans paramètre `lang` ; chaque langue
 * servie reçoit un alternate `?lang=xx` et `x-default` pointe sur la version
 * sans langue (le français par défaut).
 */
export type LienAlternate = { hreflang: string; href: string };
export type Alternates = { canonical: string; liens: LienAlternate[] };

const PARAM_LANGUE = "lang";

/** Retire `lang` et le fragment : le canonique ne dépend pas de la langue. */
export function canoniqueDe(url: string): string {
  const adresse = new URL(url);
  adresse.searchParams.delete(PARAM_LANGUE);
  adresse.hash = "";
  return adresse.toString();
}

/** URL de la même page dans une langue donnée. */
export function hrefLangue(urlCanonique: string, code: string): string {
  const adresse = new URL(urlCanonique);
  adresse.searchParams.set(PARAM_LANGUE, code);
  return adresse.toString();
}

/**
 * Construit les liens `hreflang` des langues servies, puis `x-default`.
 * Les doublons de locale sont ignorés pour n'émettre qu'un lien par langue.
 */
export function alternates(url: string, locales: readonly string[]): Alternates {
  const canonical = canoniqueDe(url);
  const codes = [...new Set(locales.map((code) => code.trim()).filter((code) => code.length > 0))];
  const liens: LienAlternate[] = codes.map((code) => ({
    hreflang: code,
    href: hrefLangue(canonical, code),
  }));
  liens.push({ hreflang: "x-default", href: canonical });
  return { canonical, liens };
}
