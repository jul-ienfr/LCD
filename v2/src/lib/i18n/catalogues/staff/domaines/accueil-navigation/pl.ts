/**
 * Catalogue staff — pl. Complet : mêmes sections et mêmes clés que fr.ts.
 */
import { pl_accueil_navigation_1 } from "./partie-1/pl";
import { pl_accueil_navigation_2 } from "./partie-2/pl";

export const pl_accueil_navigation = {
  ...pl_accueil_navigation_1,
  ...pl_accueil_navigation_2,
} as const;
