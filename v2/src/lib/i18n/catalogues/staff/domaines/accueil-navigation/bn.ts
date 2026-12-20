/**
 * Catalogue staff — bn (bengali). Traduit depuis fr.ts.
 * Source de vérité des clés : fr.ts.
 */
import { bn_accueil_navigation_1 } from "./partie-1/bn";
import { bn_accueil_navigation_2 } from "./partie-2/bn";

export const bn_accueil_navigation = {
  ...bn_accueil_navigation_1,
  ...bn_accueil_navigation_2,
} as const;
