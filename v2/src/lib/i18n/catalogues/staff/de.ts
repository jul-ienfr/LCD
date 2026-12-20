/**
 * Catalogue staff — de. Généré par scripts/i18n-migrer-staff.mjs,
 * puis maintenu à la main. Source de vérité des clés : fr.ts.
 */
import { de_accueil_navigation } from "./domaines/accueil-navigation/de";
import { de_exploitation_terrain } from "./domaines/exploitation-terrain/de";
import { de_finances_revenus } from "./domaines/finances-revenus/de";
import { de_voyageurs_relation } from "./domaines/voyageurs-relation/de";
import { de_reglages_equipe } from "./domaines/reglages-equipe/de";

export const de = {
  ...de_accueil_navigation,
  ...de_exploitation_terrain,
  ...de_finances_revenus,
  ...de_voyageurs_relation,
  ...de_reglages_equipe,
} as const;
