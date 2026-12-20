/**
 * Catalogue staff — hi (partiel : connexion, navigation, tableau de bord,
 * statuts, logements, demandes). Les autres sections replient sur le fr.
 */
import { hi_accueil_navigation } from "./domaines/accueil-navigation/hi";
import { hi_exploitation_terrain } from "./domaines/exploitation-terrain/hi";
import { hi_finances_revenus } from "./domaines/finances-revenus/hi";
import { hi_voyageurs_relation } from "./domaines/voyageurs-relation/hi";
import { hi_reglages_equipe } from "./domaines/reglages-equipe/hi";

export const hi = {
  ...hi_accueil_navigation,
  ...hi_exploitation_terrain,
  ...hi_finances_revenus,
  ...hi_voyageurs_relation,
  ...hi_reglages_equipe,
} as const;
