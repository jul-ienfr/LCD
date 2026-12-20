/**
 * Catalogue staff — en. Généré par scripts/i18n-migrer-staff.mjs,
 * puis maintenu à la main. Source de vérité des clés : fr.ts.
 */
import { en_accueil_navigation_1 } from "./partie-1/en";
import { en_accueil_navigation_2 } from "./partie-2/en";

export const en_accueil_navigation = {
  ...en_accueil_navigation_1,
  ...en_accueil_navigation_2,
} as const;
