/**
 * Catalogue staff — it. Généré par scripts/i18n-migrer-staff.mjs,
 * puis maintenu à la main. Source de vérité des clés : fr.ts.
 */
import { it_accueil_navigation } from "./domaines/accueil-navigation/it";
import { it_exploitation_terrain } from "./domaines/exploitation-terrain/it";
import { it_finances_revenus } from "./domaines/finances-revenus/it";
import { it_voyageurs_relation } from "./domaines/voyageurs-relation/it";
import { it_reglages_equipe } from "./domaines/reglages-equipe/it";

export const it = {
  ...it_accueil_navigation,
  ...it_exploitation_terrain,
  ...it_finances_revenus,
  ...it_voyageurs_relation,
  ...it_reglages_equipe,
} as const;
