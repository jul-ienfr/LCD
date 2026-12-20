/**
 * Catalogue staff — it. Généré par scripts/i18n-migrer-staff.mjs,
 * puis maintenu à la main. Source de vérité des clés : fr.ts.
 */
import { it_accueil_navigation_1 } from "./partie-1/it";
import { it_accueil_navigation_2 } from "./partie-2/it";

export const it_accueil_navigation = {
  ...it_accueil_navigation_1,
  ...it_accueil_navigation_2,
} as const;
