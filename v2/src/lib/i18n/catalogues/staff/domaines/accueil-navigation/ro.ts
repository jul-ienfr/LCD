/**
 * Catalogue staff — ro. Complet, aligné sur fr.ts (source de vérité des clés).
 */
import { ro_accueil_navigation_1 } from "./partie-1/ro";
import { ro_accueil_navigation_2 } from "./partie-2/ro";

export const ro_accueil_navigation = {
  ...ro_accueil_navigation_1,
  ...ro_accueil_navigation_2,
} as const;
