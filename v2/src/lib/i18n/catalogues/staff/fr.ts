/**
 * Catalogue staff — fr. Généré par scripts/i18n-migrer-staff.mjs,
 * puis maintenu à la main. Source de vérité des clés : fr.ts.
 */
import { fr_accueil_navigation } from "./domaines/accueil-navigation/fr";
import { fr_exploitation_terrain } from "./domaines/exploitation-terrain/fr";
import { fr_finances_revenus } from "./domaines/finances-revenus/fr";
import { fr_voyageurs_relation } from "./domaines/voyageurs-relation/fr";
import { fr_reglages_equipe } from "./domaines/reglages-equipe/fr";

export const fr = {
  ...fr_accueil_navigation,
  ...fr_exploitation_terrain,
  ...fr_finances_revenus,
  ...fr_voyageurs_relation,
  ...fr_reglages_equipe,
} as const;
