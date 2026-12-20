/**
 * Catalogue staff — es. Généré par scripts/i18n-migrer-staff.mjs,
 * puis maintenu à la main. Source de vérité des clés : fr.ts.
 */
import { es_accueil_navigation_1 } from "./partie-1/es";
import { es_accueil_navigation_2 } from "./partie-2/es";

export const es_accueil_navigation = {
  ...es_accueil_navigation_1,
  ...es_accueil_navigation_2,
} as const;
