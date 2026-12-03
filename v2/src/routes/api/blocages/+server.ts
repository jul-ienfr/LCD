/**
 * POST /api/blocages — poser un blocage manuel (spec 008, T022 bis / quater).
 *
 * Ce que cette route NE fait pas : choisir les droits. Le périmètre vient de
 * la session, la décision du domaine. La route ne fait que traduire.
 *
 * Codes :
 *   201 — créé
 *   400 — corps invalide (dates, logement)
 *   403 — hors périmètre
 *   409 — chevauchement avec un blocage existant
 */

import { json } from "@sveltejs/kit";
import { ErreurMetier } from "@/domain/erreurs";
import { peutPoserBlocage } from "@/domain/ha/blocage";
import {
  demandeurDe,
  depotBlocages,
  perimetreBlocage,
  tracerBlocage,
} from "@/lib/server/blocage-acces";
import {
  requireSession,
  tenantIdDeSession,
  verifierAccesApi,
} from "@/lib/server/session";
import type { RequestHandler } from "./$types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const JOUR = /^\d{4}-\d{2}-\d{2}$/;

function codeDeErreur(erreur: ErreurMetier): number {
  if (erreur.code === "BLOCAGE_OTA") return 409;
  if (erreur.code === "BLOCAGE_INVALIDE") return 422;
  return 400;
}

export const POST: RequestHandler = async (event) => {
  const refus = verifierAccesApi(event.locals.session, [
    "admin",
    "hote",
    "operateur",
    "proprietaire",
  ]);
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
  const debut = typeof corps.debut === "string" ? corps.debut : "";
  const fin = typeof corps.fin === "string" ? corps.fin : "";
  const motif = typeof corps.motif === "string" ? corps.motif.trim() : "";
  if (!UUID.test(logementId) || !JOUR.test(debut) || !JOUR.test(fin)) {
    return json({ erreur: "corps_invalide" }, { status: 400 });
  }
  // `fin` est exclusive : une date unique (debut === fin) ne bloque rien.
  if (fin <= debut) {
    return json({ erreur: "dates_incoherentes" }, { status: 400 });
  }

  const perimetre = await perimetreBlocage(session, tenantId);
  if (!perimetre) return json({ erreur: "hors_role" }, { status: 403 });

  const decision = peutPoserBlocage(demandeurDe(perimetre), logementId);
  if (!decision.autorise) {
    return json({ erreur: "hors_perimetre" }, { status: 403 });
  }

  const depot = depotBlocages();
  try {
    // Deux blocages qui se chevauchent sur un même logement se contrediraient
    // au moment de décider si une prolongation est possible : on refuse le
    // second plutôt que de choisir l'un des deux.
    if (await depot.chevauche(tenantId, logementId, debut, fin)) {
      return json({ erreur: "chevauchement" }, { status: 409 });
    }

    const { blocage, cree } = await depot.creer({
      tenantId,
      logementId,
      // La ref inclut l'instant : deux blocages identiques demandés deux fois
      // sont deux gestes distincts, pas un rejeu.
      ref: `manuel-${logementId}-${debut}-${fin}-${Date.now()}`,
      debut,
      fin,
      source: "manuel",
      motif: motif || null,
      acteurId: perimetre.acteur,
    });

    await tracerBlocage({
      tenantId,
      acteur: perimetre.acteur,
      action: "blocage.poser",
      blocageId: blocage.id,
      logementId,
      payload: { debut, fin, motif: blocage.motif, cree },
    });

    return json({ blocage, cree }, { status: cree ? 201 : 200 });
  } catch (erreur) {
    if (erreur instanceof ErreurMetier) {
      return json({ erreur: erreur.code }, { status: codeDeErreur(erreur) });
    }
    return json({ erreur: "blocage_impossible" }, { status: 500 });
  }
};
