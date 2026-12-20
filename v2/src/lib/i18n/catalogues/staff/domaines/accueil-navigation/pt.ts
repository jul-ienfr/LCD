/**
 * Catalogue staff — pt (pt-PT). Traduction complète, alignée sur fr.ts
 * (source de vérité des clés) : mêmes sections, mêmes clés, mêmes tableaux.
 */
import { pt_accueil_navigation_1 } from "./partie-1/pt";
import { pt_accueil_navigation_2 } from "./partie-2/pt";

export const pt_accueil_navigation = {
  ...pt_accueil_navigation_1,
  ...pt_accueil_navigation_2,
} as const;
