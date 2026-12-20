/**
 * Formats localisés — source unique pour `Intl` (spec 010, FR-007).
 *
 * Aucun `"fr-FR"` ne doit subsister dans `src/routes` : les écrans passent
 * par ces helpers, qui prennent le code de langue du registre.
 */
import { langueInfo } from "@/domain/langue";

const CACHE_DATE = new Map<string, Intl.DateTimeFormat>();
const CACHE_NOMBRE = new Map<string, Intl.NumberFormat>();

function localeDe(code: string): string {
  return langueInfo(code).intl;
}

function formateurDate(code: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const cle = `${code}|${JSON.stringify(options)}`;
  let instance = CACHE_DATE.get(cle);
  if (!instance) {
    instance = new Intl.DateTimeFormat(localeDe(code), options);
    CACHE_DATE.set(cle, instance);
  }
  return instance;
}

function formateurNombre(code: string, options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const cle = `${code}|${JSON.stringify(options)}`;
  let instance = CACHE_NOMBRE.get(cle);
  if (!instance) {
    instance = new Intl.NumberFormat(localeDe(code), options);
    CACHE_NOMBRE.set(cle, instance);
  }
  return instance;
}

function enDate(valeur: Date | string | number): Date {
  if (valeur instanceof Date) return valeur;
  if (typeof valeur === "number") return new Date(valeur);
  return new Date(valeur);
}

export function formaterDate(
  valeur: Date | string | number,
  code: string,
  style: "short" | "medium" | "long" = "medium",
): string {
  const d = enDate(valeur);
  if (Number.isNaN(d.getTime())) return String(valeur);
  return formateurDate(code, { dateStyle: style }).format(d);
}

export function formaterDateHeure(
  valeur: Date | string | number,
  code: string,
  style: "short" | "medium" = "short",
): string {
  const d = enDate(valeur);
  if (Number.isNaN(d.getTime())) return String(valeur);
  return formateurDate(code, { dateStyle: style, timeStyle: "short" }).format(d);
}

export function formaterHeure(
  valeur: Date | string | number,
  code: string,
): string {
  const d = enDate(valeur);
  if (Number.isNaN(d.getTime())) return String(valeur);
  return formateurDate(code, { timeStyle: "short" }).format(d);
}

export function formaterNombre(
  valeur: number,
  code: string,
  options: Intl.NumberFormatOptions = {},
): string {
  return formateurNombre(code, options).format(valeur);
}

/** Montants stockés en centimes, comme `lib/format.ts`. */
export function formaterEuros(centimes: number, code = "fr"): string {
  return formateurNombre(code, { style: "currency", currency: "EUR" }).format(centimes / 100);
}

export function formaterPourcentage(fraction: number, code: string): string {
  return formateurNombre(code, { style: "percent", maximumFractionDigits: 1 }).format(fraction);
}

/** Nom de mois seul (`novembre`, `November`), sans année. */
export function formaterMois(valeur: Date | string | number, code: string): string {
  const d = enDate(valeur);
  if (Number.isNaN(d.getTime())) return String(valeur);
  return formateurDate(code, { month: "long" }).format(d);
}

/** Jour et mois (`12 nov.`), sans année. */
export function formaterJourMois(valeur: Date | string | number, code: string): string {
  const d = enDate(valeur);
  if (Number.isNaN(d.getTime())) return String(valeur);
  return formateurDate(code, { day: "2-digit", month: "short" }).format(d);
}

/**
 * Format libre pour les écrans qui ont besoin d'options précises
 * (`{ day: "2-digit", month: "long", year: "numeric" }`, `dateStyle: "long"`…).
 * Remplace les `Intl.DateTimeFormat("fr-FR", …)` codés en dur dans les routes.
 */
export function formaterAvecOptions(
  valeur: Date | string | number,
  code: string,
  options: Intl.DateTimeFormatOptions,
): string {
  const d = enDate(valeur);
  if (Number.isNaN(d.getTime())) return String(valeur);
  return formateurDate(code, options).format(d);
}

/** Formateur nombre libre (euros sans centimes, pourcentages…) par locale du registre. */
export function formaterNombreAvecOptions(
  valeur: number,
  code: string,
  options: Intl.NumberFormatOptions = {},
): string {
  return formateurNombre(code, options).format(valeur);
}
