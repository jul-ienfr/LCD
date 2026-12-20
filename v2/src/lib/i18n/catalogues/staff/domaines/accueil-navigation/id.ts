/**
 * Catalogue staff — id (indonésien). Source de vérité des clés : fr.ts.
 */
import { id_accueil_navigation_1 } from "./partie-1/id";
import { id_accueil_navigation_2 } from "./partie-2/id";

export const id_accueil_navigation = {
  ...id_accueil_navigation_1,
  ...id_accueil_navigation_2,
} as const;
