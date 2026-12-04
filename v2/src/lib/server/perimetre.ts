/**
 * Périmètre de logements d'un acteur — le seul endroit qui traduit une session
 * et un rôle en liste de logements autorisés (spec « vue par groupe »).
 *
 * Règles :
 *
 *   - `super_admin` et `admin` ne sont jamais restreints : tout le parc, et on
 *     ne lit même pas les attributions. C'est ce qui permet à l'administrateur
 *     de tout modifier, y compris après s'être retiré d'un groupe.
 *   - les autres rôles lisent leur portée (`tenant` par défaut) et, si elle est
 *     `restreinte`, leurs attributions directes + celles de leurs groupes
 *     actifs. Aucune décision de niveau ici : le domaine fusionne.
 *   - l'aperçu en lecture seule ne change pas le périmètre (il ne l'élargit
 *     jamais) : un aperçu d'un compte restreint reste restreint.
 */

import {
  construirePerimetre,
  perimetreTenant,
  type PorteeLogements,
  type PerimetreLogements,
} from "@/domain/perimetre";
import { estSuperAdmin, type SessionApp } from "@/lib/server/session";
import { DrizzlePerimetreRepository } from "@/infrastructure/db/repositories/perimetre-repository";

/** Rôles qui voient et gèrent tout le parc, quelles que soient les tables. */
const ROLES_SANS_PERIMETRE = new Set(["super_admin", "admin"]);

/**
 * Portée encodée sur un compte : un administrateur ne peut pas être
 * restreint, même si `portee_logements` valait `restreinte` par accident.
 * Retourne la portée à appliquer et un drapeau « forcée », pour que l'écran
 * d'administration le dise au lieu de le corriger en silence.
 */
export function resoudrePortee(
  role: string | null | undefined,
  porteeLue: PorteeLogements,
): { portee: PorteeLogements; forcee: boolean } {
  if (ROLES_SANS_PERIMETRE.has(role ?? "")) {
    return { portee: "tenant", forcee: porteeLue === "restreinte" };
  }
  return { portee: porteeLue, forcee: false };
}

/**
 * Périmètre effectif de la session. Une erreur de lecture ne doit pas ouvrir
 * le parc : elle referme sur un périmètre restreint vide, et la route affiche
 * « aucun logement » — jamais « tout » par accident.
 */
export async function perimetreDeSession(
  session: SessionApp,
  tenantId: string,
): Promise<PerimetreLogements> {
  const role = session.user.role ?? "";
  if (estSuperAdmin(session) || ROLES_SANS_PERIMETRE.has(role)) {
    return perimetreTenant();
  }

  const repo = new DrizzlePerimetreRepository();
  try {
    const lue = await repo.porteeUtilisateur(tenantId, session.user.id);
    const { portee } = resoudrePortee(role, lue);
    if (portee === "tenant") return perimetreTenant();
    const attributions = await repo.attributionsEffectives(
      tenantId,
      session.user.id,
    );
    return construirePerimetre("restreinte", attributions);
  } catch {
    return construirePerimetre("restreinte", []);
  }
}

/** Vrai quand l'acteur agit sur tout le parc (admin, super-admin, portée tenant). */
export function agitSurToutLeParc(perimetre: PerimetreLogements): boolean {
  return perimetre.toutLeTenant;
}