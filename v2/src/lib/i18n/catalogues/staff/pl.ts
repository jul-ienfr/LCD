/**
 * Catalogue staff — pl. Complet : mêmes sections et mêmes clés que fr.ts.
 */
import { pl_accueil_navigation } from "./domaines/accueil-navigation/pl";
import { pl_exploitation_terrain } from "./domaines/exploitation-terrain/pl";
import { pl_finances_revenus } from "./domaines/finances-revenus/pl";
import { pl_voyageurs_relation } from "./domaines/voyageurs-relation/pl";
import { pl_reglages_equipe } from "./domaines/reglages-equipe/pl";

export const pl = {
  ...pl_accueil_navigation,
  ...pl_exploitation_terrain,
  ...pl_finances_revenus,
  ...pl_voyageurs_relation,
  ...pl_reglages_equipe,
} as const;
