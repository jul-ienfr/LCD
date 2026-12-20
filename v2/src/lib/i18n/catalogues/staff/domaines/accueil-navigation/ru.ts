/**
 * Catalogue staff — ru (partiel : connexion, navigation, tableau de bord,
 * statuts, logements, demandes). Les autres sections replient sur le fr.
 */
import { ru_accueil_navigation_1 } from "./partie-1/ru";
import { ru_accueil_navigation_2 } from "./partie-2/ru";

export const ru_accueil_navigation = {
  ...ru_accueil_navigation_1,
  ...ru_accueil_navigation_2,
} as const;
