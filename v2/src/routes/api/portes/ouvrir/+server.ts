/**
 * POST /api/portes/ouvrir — le seul chemin d'ouverture (spec 007).
 *
 * Réponse 200 pour tout résultat métier, refus compris : un refus n'est pas
 * une erreur serveur. 400 pour un corps invalide, 403 hors tenant.
 *
 * La logique est dans `lib/server/service-ouverture.ts`, partagée avec
 * l'écran `/hote/portes` : une seule implémentation, donc aucune divergence
 * possible entre l'API et l'interface.
 */

import { json } from "@sveltejs/kit";
import { ouvrirDepuisLcd } from "@/lib/server/service-ouverture";
import {
  requireSession,
  tenantIdDeSession,
  verifierAccesApi,
} from "@/lib/server/session";
import type { RequestHandler } from "./$types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const POST: RequestHandler = async (event) => {
  const refus = verifierAccesApi(event.locals.session, ["admin", "hote"]);
  if (refus) return refus;

  const session = requireSession(event);
  const tenantId = tenantIdDeSession(session);

  let corps: Record<string, unknown>;
  try {
    corps = (await event.request.json()) as Record<string, unknown>;
  } catch {
    return json({ erreur: "corps_invalide" }, { status: 400 });
  }

  const logementId = typeof corps.logementId === "string" ? corps.logementId : "";
  const porteId = typeof corps.porteId === "string" ? corps.porteId : "";
  if (!UUID.test(logementId) || !UUID.test(porteId)) {
    return json({ erreur: "corps_invalide" }, { status: 400 });
  }

  const issue = await ouvrirDepuisLcd({
    tenantId,
    logementId,
    porteId,
    confirme: corps.confirme === true,
    source: corps.source === "automation" ? "automation" : "manuel",
    acteur: session.user.email ?? session.user.id,
  });

  if (issue.type === "hors_tenant") {
    return json({ erreur: "hors_tenant" }, { status: 403 });
  }
  return json(issue.resultat, { status: 200 });
};