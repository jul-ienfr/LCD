/**
 * Catalogue staff — zh-CN (chinois simplifié). Complet : toutes les sections
 * et clés de fr.ts. Relecture native requise.
 */
import { zhCN_accueil_navigation } from "./domaines/accueil-navigation/zh-CN";
import { zhCN_exploitation_terrain } from "./domaines/exploitation-terrain/zh-CN";
import { zhCN_finances_revenus } from "./domaines/finances-revenus/zh-CN";
import { zhCN_voyageurs_relation } from "./domaines/voyageurs-relation/zh-CN";
import { zhCN_reglages_equipe } from "./domaines/reglages-equipe/zh-CN";

export const zhCN = {
  ...zhCN_accueil_navigation,
  ...zhCN_exploitation_terrain,
  ...zhCN_finances_revenus,
  ...zhCN_voyageurs_relation,
  ...zhCN_reglages_equipe,
} as const;
