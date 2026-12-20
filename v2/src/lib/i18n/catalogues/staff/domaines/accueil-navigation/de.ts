/**
 * Catalogue staff — de. Généré par scripts/i18n-migrer-staff.mjs,
 * puis maintenu à la main. Source de vérité des clés : fr.ts.
 */
import { de_accueil_navigation_1 } from "./partie-1/de";
import { de_accueil_navigation_2 } from "./partie-2/de";

export const de_accueil_navigation = {
  ...de_accueil_navigation_1,
  ...de_accueil_navigation_2,
} as const;
