/**
 * Catalogue staff — hi (partiel : connexion, navigation, tableau de bord,
 * statuts, logements, demandes). Les autres sections replient sur le fr.
 */
import { hi_accueil_navigation_1 } from "./partie-1/hi";
import { hi_accueil_navigation_2 } from "./partie-2/hi";

export const hi_accueil_navigation = {
  ...hi_accueil_navigation_1,
  ...hi_accueil_navigation_2,
} as const;
