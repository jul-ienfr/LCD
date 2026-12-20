/**
 * Résolution du profil HA depuis une session (spec 008, T012).
 *
 * Une seule table, utilisée par la route API et par l'écran hôte : sinon un
 * rôle ajouté d'un côté et oublié de l'autre produirait deux vérités. Le
 * profil n'est JAMAIS lu dans une URL ou un corps de requête.
 */

import type { ProfilHa } from "@/domain/ha/droits";

export function profilHaDepuisRole(
  role: string | null | undefined,
): ProfilHa | null {
  const brut = role ?? "";
  if (brut === "super_admin" || brut === "admin") return "admin";
  if (brut === "hote" || brut === "operateur") return "gestionnaire";
  if (brut === "proprietaire") return "proprietaire";
  return null;
}
