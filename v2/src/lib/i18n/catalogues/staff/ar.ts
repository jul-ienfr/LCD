/**
 * Catalogue staff — ar. Traduction en arabe standard moderne, alignée sur
 * les clés et la structure de fr.ts (source de vérité).
 */
import { ar_accueil_navigation } from "./domaines/accueil-navigation/ar";
import { ar_exploitation_terrain } from "./domaines/exploitation-terrain/ar";
import { ar_finances_revenus } from "./domaines/finances-revenus/ar";
import { ar_voyageurs_relation } from "./domaines/voyageurs-relation/ar";
import { ar_reglages_equipe } from "./domaines/reglages-equipe/ar";

export const ar = {
  ...ar_accueil_navigation,
  ...ar_exploitation_terrain,
  ...ar_finances_revenus,
  ...ar_voyageurs_relation,
  ...ar_reglages_equipe,
} as const;
