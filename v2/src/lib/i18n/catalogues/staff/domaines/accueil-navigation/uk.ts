/**
 * Catalogue staff — uk. Traduit depuis fr.ts, qui reste la source de vérité
 * des clés et de la structure.
 */
import { uk_accueil_navigation_1 } from "./partie-1/uk";
import { uk_accueil_navigation_2 } from "./partie-2/uk";

export const uk_accueil_navigation = {
  ...uk_accueil_navigation_1,
  ...uk_accueil_navigation_2,
} as const;
