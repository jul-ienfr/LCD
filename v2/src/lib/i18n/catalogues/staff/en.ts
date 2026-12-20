/**
 * Catalogue staff — en. Généré par scripts/i18n-migrer-staff.mjs,
 * puis maintenu à la main. Source de vérité des clés : fr.ts.
 */
import { en_accueil_navigation } from "./domaines/accueil-navigation/en";
import { en_exploitation_terrain } from "./domaines/exploitation-terrain/en";
import { en_finances_revenus } from "./domaines/finances-revenus/en";
import { en_voyageurs_relation } from "./domaines/voyageurs-relation/en";
import { en_reglages_equipe } from "./domaines/reglages-equipe/en";

export const en = {
  ...en_accueil_navigation,
  ...en_exploitation_terrain,
  ...en_finances_revenus,
  ...en_voyageurs_relation,
  ...en_reglages_equipe,
} as const;
