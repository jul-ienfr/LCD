/**
 * Catalogue staff — uk. Traduit depuis fr.ts, qui reste la source de vérité
 * des clés et de la structure.
 */
import { uk_accueil_navigation } from "./domaines/accueil-navigation/uk";
import { uk_exploitation_terrain } from "./domaines/exploitation-terrain/uk";
import { uk_finances_revenus } from "./domaines/finances-revenus/uk";
import { uk_voyageurs_relation } from "./domaines/voyageurs-relation/uk";
import { uk_reglages_equipe } from "./domaines/reglages-equipe/uk";

export const uk = {
  ...uk_accueil_navigation,
  ...uk_exploitation_terrain,
  ...uk_finances_revenus,
  ...uk_voyageurs_relation,
  ...uk_reglages_equipe,
} as const;
