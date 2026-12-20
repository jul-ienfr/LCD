/**
 * Catalogue staff — ro. Complet, aligné sur fr.ts (source de vérité des clés).
 */
import { ro_accueil_navigation } from "./domaines/accueil-navigation/ro";
import { ro_exploitation_terrain } from "./domaines/exploitation-terrain/ro";
import { ro_finances_revenus } from "./domaines/finances-revenus/ro";
import { ro_voyageurs_relation } from "./domaines/voyageurs-relation/ro";
import { ro_reglages_equipe } from "./domaines/reglages-equipe/ro";

export const ro = {
  ...ro_accueil_navigation,
  ...ro_exploitation_terrain,
  ...ro_finances_revenus,
  ...ro_voyageurs_relation,
  ...ro_reglages_equipe,
} as const;
