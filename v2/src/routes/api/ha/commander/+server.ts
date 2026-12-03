/**
 * POST /api/ha/commander — commande Home Assistant depuis LCD (spec 008, T014).
 *
 * Le profil n'est JAMAIS lu dans le corps de la requête : il est déduit de la
 * session (staff) ou du jeton signé (voyageur). Un corps qui porterait un
 * `profil` est ignoré, et un voyageur ne peut pas désigner un autre séjour que
 * celui de son jeton.
 *
 * Réponses :
 *   200 — résultat métier (performed, refused, failed, sans_effet)
 *   400 — corps invalide
 *   401/403 — session absente ou hors rôle
 *   409 — requête rejouée avec un `ref` différent en cours (improbable, voir T017)
 *   429 — quota atteint (le service le rend en `refused: quota_depasse`, 200)
 *
 * Un refus métier rend 200 : ce n'est pas une erreur serveur. Le jour où le
 * quota est un vrai 429, c'est l'appelant qui le transforme — pas cette route,
 * qui ne fait que rapporter un résultat.
 */

import { json } from "@sveltejs/kit";
import type { ProfilHa } from "@/domain/ha/droits";
import { logErreur } from "@/lib/logger";
import { commanderDepuisLcd } from "@/lib/server/service-commande-ha";
import {
  tenantIdDeSession,
  verifierAccesApi,
} from "@/lib/server/session";
import { verifierTokenVoyageur } from "@/lib/voyageur-token";
import type { RequestHandler } from "./$types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Rôle de session → profil HA. `operateur` est l'alias de `hote`. */
function profilDepuisRole(role: string | null | undefined): ProfilHa | null {
  const brut = role ?? "";
  if (brut === "super_admin" || brut === "admin") return "admin";
  if (brut === "hote" || brut === "operateur") return "gestionnaire";
  if (brut === "proprietaire") return "proprietaire";
  return null;
}

export const POST: RequestHandler = async ({ request, locals, url }) => {
  let corps: Record<string, unknown>;
  try {
    corps = (await request.json()) as Record<string, unknown>;
  } catch {
    return json({ erreur: "corps_invalide" }, { status: 400 });
  }

  const logementId = typeof corps.logementId === "string" ? corps.logementId : "";
  const capacite = typeof corps.capacite === "string" ? corps.capacite : "";
  const cible = typeof corps.cible === "string" ? corps.cible : "";
  const ref = typeof corps.ref === "string" && corps.ref ? corps.ref : crypto.randomUUID();
  if (!UUID.test(logementId) || !capacite || !cible) {
    return json({ erreur: "corps_invalide" }, { status: 400 });
  }

  // Deux voies d'identité, jamais mélangées :
  //   - jeton voyageur (lien signé) → profil voyageur, séjour du jeton ;
  //   - session staff → profil déduit du rôle.
  // Un corps qui porterait `profil` est ignoré par construction : on ne le lit
  // jamais.
  const token = url.searchParams.get("t") ?? "";
  let profil: ProfilHa | null = null;
  let tenantId: string | null = null;
  let acteur: string | null = null;
  let sejour: { reservationId: string; logementId: string } | null = null;

  if (token) {
    const payload = verifierTokenVoyageur(token);
    if (!payload) return json({ erreur: "jeton_invalide" }, { status: 401 });
    if (payload.logementId !== logementId) {
      return json({ erreur: "hors_tenant" }, { status: 403 });
    }
    profil = "voyageur";
    tenantId = payload.tenantId;
    acteur = `voyageur:${payload.reservationId}`;
    sejour = {
      reservationId: payload.reservationId,
      logementId: payload.logementId,
    };
  } else {
    const refus = verifierAccesApi(locals.session, [
      "admin",
      "hote",
      "operateur",
      "proprietaire",
    ]);
    if (refus) return refus;
    profil = profilDepuisRole(locals.session?.user.role);
    if (!profil) return json({ erreur: "hors_role" }, { status: 403 });
    tenantId = tenantIdDeSession(locals.session!);
    acteur = locals.session?.user.email ?? locals.session?.user.id ?? "inconnu";
  }

  try {
    const resultat = await commanderDepuisLcd(
      {
        tenantId: tenantId!,
        logementId,
        capacite,
        cible,
        valeur: corps.valeur,
        acteur: acteur!,
        profil,
        // Seul `confirme: true` explicite ouvre une porte. Le corps ne peut
        // pas élargir le droit : la capacité et le profil restent décidés par
        // la session.
        confirme: corps.confirme === true,
        sejour,
      },
      ref,
    );
    return json({ ...resultat, ref }, { status: 200 });
  } catch (erreur) {
    logErreur("ha.commander.route", erreur, { tenantId, logementId, capacite });
    return json({ erreur: "commande_impossible" }, { status: 500 });
  }
};
