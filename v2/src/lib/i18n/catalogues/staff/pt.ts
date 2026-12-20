/**
 * Catalogue staff — pt (pt-PT). Traduction complète, alignée sur fr.ts
 * (source de vérité des clés) : mêmes sections, mêmes clés, mêmes tableaux.
 */
import { pt_accueil_navigation } from "./domaines/accueil-navigation/pt";
import { pt_exploitation_terrain } from "./domaines/exploitation-terrain/pt";
import { pt_finances_revenus } from "./domaines/finances-revenus/pt";
import { pt_voyageurs_relation } from "./domaines/voyageurs-relation/pt";
import { pt_reglages_equipe } from "./domaines/reglages-equipe/pt";

export const pt = {
  ...pt_accueil_navigation,
  ...pt_exploitation_terrain,
  ...pt_finances_revenus,
  ...pt_voyageurs_relation,
  ...pt_reglages_equipe,
} as const;
