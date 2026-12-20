/**
 * Catalogue staff — zh-CN (chinois simplifié). Complet : toutes les sections
 * et clés de fr.ts. Relecture native requise.
 */
import { zhCN_accueil_navigation_1 } from "./partie-1/zh-CN";
import { zhCN_accueil_navigation_2 } from "./partie-2/zh-CN";

export const zhCN_accueil_navigation = {
  ...zhCN_accueil_navigation_1,
  ...zhCN_accueil_navigation_2,
} as const;
