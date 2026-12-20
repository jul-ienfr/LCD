/**
 * Catalogue staff — ru (partiel : connexion, navigation, tableau de bord,
 * statuts, logements, demandes). Les autres sections replient sur le fr.
 */
import { ru_accueil_navigation } from "./domaines/accueil-navigation/ru";
import { ru_exploitation_terrain } from "./domaines/exploitation-terrain/ru";
import { ru_finances_revenus } from "./domaines/finances-revenus/ru";
import { ru_voyageurs_relation } from "./domaines/voyageurs-relation/ru";
import { ru_reglages_equipe } from "./domaines/reglages-equipe/ru";

export const ru = {
  ...ru_accueil_navigation,
  ...ru_exploitation_terrain,
  ...ru_finances_revenus,
  ...ru_voyageurs_relation,
  ...ru_reglages_equipe,
} as const;
