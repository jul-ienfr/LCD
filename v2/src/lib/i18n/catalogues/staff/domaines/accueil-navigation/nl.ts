/**
 * Catalogue staff — nl. Source de vérité des clés : fr.ts.
 */
import { nl_accueil_navigation_1 } from "./partie-1/nl";
import { nl_accueil_navigation_2 } from "./partie-2/nl";

export const nl_accueil_navigation = {
  ...nl_accueil_navigation_1,
  ...nl_accueil_navigation_2,
} as const;
