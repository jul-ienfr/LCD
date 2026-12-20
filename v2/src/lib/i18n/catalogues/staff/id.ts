/**
 * Catalogue staff — id (indonésien). Source de vérité des clés : fr.ts.
 */
import { id_accueil_navigation } from "./domaines/accueil-navigation/id";
import { id_exploitation_terrain } from "./domaines/exploitation-terrain/id";
import { id_finances_revenus } from "./domaines/finances-revenus/id";
import { id_voyageurs_relation } from "./domaines/voyageurs-relation/id";
import { id_reglages_equipe } from "./domaines/reglages-equipe/id";

export const id = {
  ...id_accueil_navigation,
  ...id_exploitation_terrain,
  ...id_finances_revenus,
  ...id_voyageurs_relation,
  ...id_reglages_equipe,
} as const;
