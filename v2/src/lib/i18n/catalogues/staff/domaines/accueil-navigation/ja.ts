/**
 * Catalogue staff — ja (japonais). Relecture native requise.
 * Source de vérité des clés : fr.ts.
 */
import { ja_accueil_navigation_1 } from "./partie-1/ja";
import { ja_accueil_navigation_2 } from "./partie-2/ja";

export const ja_accueil_navigation = {
  ...ja_accueil_navigation_1,
  ...ja_accueil_navigation_2,
} as const;
