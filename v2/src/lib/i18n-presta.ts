/**
 * Façade i18n — presta. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsPresta = NonNullable<CatalogueStaff["presta"]>;

export function traductionsPresta(langue: string | null | undefined): TraductionsPresta {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["presta"] as TraductionsPresta, catalogue["presta"]) } as TraductionsPresta;
}

/** Codes de succès d'une action de l'espace prestataire. */
export const CODES_RETOUR_PRESTA = [
  "preuve",
  "pointage_debut",
  "pointage_fin",
  "statut",
  "dispatch_accepte",
  "dispatch_refuse",
  "probleme",
] as const;
export type CodeRetourPresta = (typeof CODES_RETOUR_PRESTA)[number];

/** Codes d'échec d'une action de l'espace prestataire. */
export const CODES_ERREUR_PRESTA = [
  "preuve",
  "pointage",
  "statut",
  "dispatch",
  "probleme",
  "droits",
  "inattendu",
] as const;
export type CodeErreurPresta = (typeof CODES_ERREUR_PRESTA)[number];
