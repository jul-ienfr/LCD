/**
 * Registre unique des langues — spec 010.
 *
 * Domaine pur : aucune dépendance SvelteKit, aucun import framework. Toutes
 * les listes de langues de l'application (staff, voyageur, public, guide)
 * sont dérivées d'ici ; aucun autre fichier ne déclare un code de langue.
 */

export const SURFACES = ["invite", "staff"] as const;
export type Surface = (typeof SURFACES)[number];

export const VAGUES = [0, 1, 2, 3, 4] as const;
export type Vague = (typeof VAGUES)[number];

export interface Locale {
  /** Code BCP-47 exposé dans les URL et les catalogues. */
  readonly code: string;
  /** Nom natif, affiché tel quel dans le sélecteur. */
  readonly nom: string;
  /** Sens d'écriture du document. */
  readonly dir: "ltr" | "rtl";
  /** Locale passée à `Intl` (dates, nombres, pluriels). */
  readonly intl: string;
  /** Vague de déploiement : 0 = historique, 4 = conditionnelle. */
  readonly vague: Vague;
  /** Surfaces servies. */
  readonly surfaces: readonly Surface[];
  /** Vrai si la locale a un catalogue complet et peut être publiée. */
  readonly publie: boolean;
  /** Repli si la locale n'est pas disponible (ex. zh-TW → zh-CN). */
  readonly repli?: string;
}

export const LOCALES = [
  { code: "fr", nom: "Français", dir: "ltr", intl: "fr-FR", vague: 0, surfaces: ["invite", "staff"], publie: true },
  { code: "en", nom: "English", dir: "ltr", intl: "en-GB", vague: 0, surfaces: ["invite", "staff"], publie: true },
  { code: "de", nom: "Deutsch", dir: "ltr", intl: "de-DE", vague: 0, surfaces: ["invite", "staff"], publie: true },
  { code: "nl", nom: "Nederlands", dir: "ltr", intl: "nl-NL", vague: 0, surfaces: ["invite", "staff"], publie: true },
  { code: "es", nom: "Español", dir: "ltr", intl: "es-ES", vague: 0, surfaces: ["invite", "staff"], publie: true },
  { code: "it", nom: "Italiano", dir: "ltr", intl: "it-IT", vague: 0, surfaces: ["invite", "staff"], publie: true },
  { code: "pt", nom: "Português", dir: "ltr", intl: "pt-PT", vague: 1, surfaces: ["invite", "staff"], publie: true, repli: "pt" },
  { code: "pl", nom: "Polski", dir: "ltr", intl: "pl-PL", vague: 1, surfaces: ["invite", "staff"], publie: true },
  { code: "ru", nom: "Русский", dir: "ltr", intl: "ru-RU", vague: 1, surfaces: ["invite", "staff"], publie: true },
  { code: "zh-CN", nom: "中文（简体）", dir: "ltr", intl: "zh-CN", vague: 2, surfaces: ["invite", "staff"], publie: true, repli: "zh-CN" },
  { code: "ja", nom: "日本語", dir: "ltr", intl: "ja-JP", vague: 2, surfaces: ["invite", "staff"], publie: true },
  { code: "ar", nom: "العربية", dir: "rtl", intl: "ar", vague: 2, surfaces: ["invite", "staff"], publie: true },
  { code: "uk", nom: "Українська", dir: "ltr", intl: "uk-UA", vague: 3, surfaces: ["invite", "staff"], publie: true },
  { code: "ro", nom: "Română", dir: "ltr", intl: "ro-RO", vague: 3, surfaces: ["invite", "staff"], publie: true },
  { code: "hi", nom: "हिन्दी", dir: "ltr", intl: "hi-IN", vague: 4, surfaces: ["invite", "staff"], publie: true },
  { code: "bn", nom: "বাংলা", dir: "ltr", intl: "bn-BD", vague: 4, surfaces: ["invite", "staff"], publie: true },
  { code: "id", nom: "Bahasa Indonesia", dir: "ltr", intl: "id-ID", vague: 4, surfaces: ["invite", "staff"], publie: true },
  { code: "ur", nom: "اردو", dir: "rtl", intl: "ur-PK", vague: 4, surfaces: ["invite", "staff"], publie: true },
] as const satisfies readonly Locale[];

export type CodeLocale = (typeof LOCALES)[number]["code"];

export const LOCALE_PAR_CODE = new Map<string, Locale>(
  LOCALES.map((locale) => [locale.code as string, locale as Locale]),
);

/** Locales d'une surface, dans l'ordre d'affichage du sélecteur. */
export function localesDe(surface: Surface): readonly Locale[] {
  return LOCALES.filter((locale) => locale.surfaces.includes(surface));
}

export function estCodeLocale(valeur: string | null | undefined): valeur is CodeLocale {
  return typeof valeur === "string" && LOCALE_PAR_CODE.has(valeur);
}

/**
 * Normalise un code reçu (URL, cookie, `Accept-Language`) vers une locale du
 * registre. `pt-BR` → `pt`, `en-US` → `en`, `zh-TW` → `zh-CN`, casse ignorée.
 */
export function normaliserCode(valeur: string | null | undefined): CodeLocale | null {
  if (!valeur) return null;
  const brut = valeur.trim().replace(/_/g, "-");
  if (!brut) return null;

  if (estCodeLocale(brut)) return brut;

  const minuscule = brut.toLowerCase();
  const exact = LOCALES.find((locale) => locale.code.toLowerCase() === minuscule);
  if (exact) return exact.code;

  const base = minuscule.split("-")[0];
  const parBase = LOCALES.find(
    (locale) => locale.code.toLowerCase() === base || locale.code.toLowerCase().split("-")[0] === base,
  );
  return parBase?.code ?? null;
}

/** Région d'un code (`pt-BR` → `BR`), utile pour les variantes. */
export function regionDe(valeur: string): string | null {
  const parties = valeur.replace(/_/g, "-").split("-");
  const region = parties[1];
  return region ? region.toUpperCase() : null;
}

export function langueInfo(code: string): Locale {
  return LOCALE_PAR_CODE.get(code) ?? LOCALE_PAR_CODE.get("fr")!;
}

export function dirDe(code: string): "ltr" | "rtl" {
  return langueInfo(code).dir;
}

/**
 * Meilleur match d'un en-tête `Accept-Language` : parcourt les langues par
 * qualité décroissante et retourne la première servie par la surface.
 */
export function depuisAcceptLanguage(
  entete: string | null | undefined,
  disponibles: readonly string[],
): CodeLocale | null {
  if (!entete) return null;
  const candidates = entete
    .split(",")
    .map((partie) => {
      const [code = "", ...parametres] = partie.trim().split(";");
      const q = parametres
        .map((p) => p.trim())
        .find((p) => p.startsWith("q="));
      return { code: code.trim(), q: q ? Number(q.slice(2)) : 1 };
    })
    .filter((c) => c.code)
    .sort((a, b) => b.q - a.q);

  for (const { code } of candidates) {
    if (code === "*") continue;
    const normalise = normaliserCode(code);
    if (normalise && disponibles.includes(normalise)) return normalise;
  }
  return null;
}
