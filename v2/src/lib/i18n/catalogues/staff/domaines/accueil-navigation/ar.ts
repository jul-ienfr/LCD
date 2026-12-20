/**
 * Catalogue staff — ar. Traduction en arabe standard moderne, alignée sur
 * les clés et la structure de fr.ts (source de vérité).
 */
import { ar_accueil_navigation_1 } from "./partie-1/ar";
import { ar_accueil_navigation_2 } from "./partie-2/ar";

export const ar_accueil_navigation = {
  ...ar_accueil_navigation_1,
  ...ar_accueil_navigation_2,
} as const;
