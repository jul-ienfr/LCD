/**
 * Catalogue staff — ur (partiel : connexion, navigation, tableau de bord,
 * statuts, logements, demandes). Les autres sections replient sur le fr.
 */
import { ur_accueil_navigation } from "./domaines/accueil-navigation/ur";
import { ur_exploitation_terrain } from "./domaines/exploitation-terrain/ur";
import { ur_finances_revenus } from "./domaines/finances-revenus/ur";
import { ur_voyageurs_relation } from "./domaines/voyageurs-relation/ur";
import { ur_reglages_equipe } from "./domaines/reglages-equipe/ur";

export const ur = {
  ...ur_accueil_navigation,
  ...ur_exploitation_terrain,
  ...ur_finances_revenus,
  ...ur_voyageurs_relation,
  ...ur_reglages_equipe,
} as const;
