/**
 * Catalogue staff — ja (japonais). Relecture native requise.
 * Source de vérité des clés : fr.ts.
 */
import { ja_accueil_navigation } from "./domaines/accueil-navigation/ja";
import { ja_exploitation_terrain } from "./domaines/exploitation-terrain/ja";
import { ja_finances_revenus } from "./domaines/finances-revenus/ja";
import { ja_voyageurs_relation } from "./domaines/voyageurs-relation/ja";
import { ja_reglages_equipe } from "./domaines/reglages-equipe/ja";

export const ja = {
  ...ja_accueil_navigation,
  ...ja_exploitation_terrain,
  ...ja_finances_revenus,
  ...ja_voyageurs_relation,
  ...ja_reglages_equipe,
} as const;
