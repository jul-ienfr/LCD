/**
 * Flags de fonctionnalité par tenant (T011, spec 006).
 *
 * Le référentiel des modules et les règles de blocage vivent dans le domaine
 * pur (`@/domain/modules-tenant`) : ce fichier ne garde que les helpers de
 * lecture/validation utilisés par la page `/supervision/modules` et les tests.
 *
 * Convention appliquée par `doitFermerModule` : **aucun flag écrit (`NULL`) =
 * aucun module fermé**. Un espace ne perd donc jamais un module par accident ;
 * seule une écriture explicite du super-admin ferme quelque chose.
 */

import {
  FLAGS_TENANT,
  type FlagTenant,
  type FlagsTenant,
} from "@/domain/modules-tenant";

export { FLAGS_TENANT, type FlagTenant, type FlagsTenant };

/**
 * Vérifie si un flag est explicitement actif pour un tenant donné.
 * @param flags - L'objet flags du tenant (jsonb depuis la DB)
 * @param flag - Le flag à vérifier
 * @returns true si le flag est explicitement true, false sinon
 */
export function flagActif(
  flags: FlagsTenant | null | undefined,
  flag: FlagTenant,
): boolean {
  if (!flags) return false;
  return flags[flag] === true;
}

/**
 * Valeurs proposées par défaut dans l'écran de réglages, pour un espace qui
 * n'a encore aucun flag écrit. `null` est la valeur réelle : rien n'est fermé.
 */
export function flagsParDefaut(): FlagsTenant | null {
  return null;
}

/**
 * Valide qu'un objet flags ne contient que des clés connues.
 * Utile pour rejeter une entrée utilisateur malformée.
 */
export function validerFlags(flags: unknown): FlagsTenant | null {
  if (flags === null || flags === undefined) return null;
  if (typeof flags !== "object" || Array.isArray(flags)) return null;
  const resultat: FlagsTenant = {};
  for (const [cle, valeur] of Object.entries(flags as Record<string, unknown>)) {
    if ((FLAGS_TENANT as readonly string[]).includes(cle)) {
      resultat[cle as FlagTenant] = valeur === true;
    }
  }
  return resultat;
}
