/**
 * Catalogue staff — nl. Source de vérité des clés : fr.ts.
 */
import { nl_accueil_navigation } from "./domaines/accueil-navigation/nl";
import { nl_exploitation_terrain } from "./domaines/exploitation-terrain/nl";
import { nl_finances_revenus } from "./domaines/finances-revenus/nl";
import { nl_voyageurs_relation } from "./domaines/voyageurs-relation/nl";
import { nl_reglages_equipe } from "./domaines/reglages-equipe/nl";

export const nl = {
  ...nl_accueil_navigation,
  ...nl_exploitation_terrain,
  ...nl_finances_revenus,
  ...nl_voyageurs_relation,
  ...nl_reglages_equipe,
} as const;
