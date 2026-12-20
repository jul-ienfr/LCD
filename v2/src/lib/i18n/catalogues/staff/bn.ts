/**
 * Catalogue staff — bn (bengali). Traduit depuis fr.ts.
 * Source de vérité des clés : fr.ts.
 */
import { bn_accueil_navigation } from "./domaines/accueil-navigation/bn";
import { bn_exploitation_terrain } from "./domaines/exploitation-terrain/bn";
import { bn_finances_revenus } from "./domaines/finances-revenus/bn";
import { bn_voyageurs_relation } from "./domaines/voyageurs-relation/bn";
import { bn_reglages_equipe } from "./domaines/reglages-equipe/bn";

export const bn = {
  ...bn_accueil_navigation,
  ...bn_exploitation_terrain,
  ...bn_finances_revenus,
  ...bn_voyageurs_relation,
  ...bn_reglages_equipe,
} as const;
