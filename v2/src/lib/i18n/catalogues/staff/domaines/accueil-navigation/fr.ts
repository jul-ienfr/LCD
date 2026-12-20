/**
 * Catalogue staff — fr. Généré par scripts/i18n-migrer-staff.mjs,
 * puis maintenu à la main. Source de vérité des clés : fr.ts.
 */
import { fr_accueil_navigation_1 } from "./partie-1/fr";
import { fr_accueil_navigation_2 } from "./partie-2/fr";

export const fr_accueil_navigation = {
  ...fr_accueil_navigation_1,
  ...fr_accueil_navigation_2,
} as const;
