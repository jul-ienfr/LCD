/**
 * Catalogue staff — es. Généré par scripts/i18n-migrer-staff.mjs,
 * puis maintenu à la main. Source de vérité des clés : fr.ts.
 */
import { es_accueil_navigation } from "./domaines/accueil-navigation/es";
import { es_exploitation_terrain } from "./domaines/exploitation-terrain/es";
import { es_finances_revenus } from "./domaines/finances-revenus/es";
import { es_voyageurs_relation } from "./domaines/voyageurs-relation/es";
import { es_reglages_equipe } from "./domaines/reglages-equipe/es";

export const es = {
  ...es_accueil_navigation,
  ...es_exploitation_terrain,
  ...es_finances_revenus,
  ...es_voyageurs_relation,
  ...es_reglages_equipe,
} as const;
