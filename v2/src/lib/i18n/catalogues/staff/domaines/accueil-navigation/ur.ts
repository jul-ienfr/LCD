/**
 * Catalogue staff — ur (partiel : connexion, navigation, tableau de bord,
 * statuts, logements, demandes). Les autres sections replient sur le fr.
 */
import { ur_accueil_navigation_1 } from "./partie-1/ur";
import { ur_accueil_navigation_2 } from "./partie-2/ur";

export const ur_accueil_navigation = {
  ...ur_accueil_navigation_1,
  ...ur_accueil_navigation_2,
} as const;
