/**
 * DELETE /api/blocages/{id} — retirer un blocage manuel (spec 008, T022 quinquies).
 *
 * Retrait ouvert à l'auteur, à un administrateur, et au propriétaire du
 * logement. Un blocage OTA n'est jamais retiré à la main (`409 source_ota`) :
 * il disparaît quand son flux le retire.
 *
 * Un identifiant inconnu rend `200 { supprime: false }` : le résultat visé est
 * atteint, et un double clic ne doit pas produire d'alerte.
 */

import { json } from "@sveltejs/kit";
import { ErreurMetier } from "@/domain/erreurs";
import { exigerBlocageAutorise, peutRetirerBlocage } from "@/domain/ha/blocage";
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

export const DELETE: RequestHandler = async (event) => {
  const refus = verifierAccesApi(event.locals.session, [
    "admin",
    "hote",
    "operateur",
    "proprietaire",
  ]);
  if (refus) return refus;

  const session = requireSession(event);
  const tenantId = tenantIdDeSession(session);
  const id = event.params.id ?? "";
  if (!UUID.test(id)) return json({ erreur: "corps_invalide" }, { status: 400 });

  const perimetre = await perimetreBlocage(session, tenantId);
  if (!perimetre) return json({ erreur: "hors_role" }, { status: 403 });

  const depot = depotBlocages();
  const blocage = await depot.trouverParId(tenantId, id);
  // Déjà absent : le résultat visé est atteint. On ne le présente pas comme
  // une erreur, pour qu'un double clic ne produise pas d'alerte.
  if (!blocage) return json({ ok: true, supprime: false }, { status: 200 });

  try {
    exigerBlocageAutorise(
      peutRetirerBlocage(demandeurDe(perimetre), {
        logementId: blocage.logementId,
        source: blocage.source,
        acteurId: blocage.acteurId ?? null,
      }),
    );
    await depot.supprimer(tenantId, id);
    await tracerBlocage({
      tenantId,
      acteur: perimetre.acteur,
      action: "blocage.retirer",
      blocageId: id,
      logementId: blocage.logementId,
      payload: { debut: blocage.debut, fin: blocage.fin, source: blocage.source },
    });
    return json({ ok: true, supprime: true }, { status: 200 });
  } catch (erreur) {
    if (erreur instanceof ErreurMetier) {
      if (erreur.code === "BLOCAGE_INVALIDE") {
        // Deux refus différents derrière le même code : l'un est « pas ton
        // logement », l'autre « pas ton blocage ». Le message du domaine le
        // dit déjà, on le rend tel quel.
        return json({ erreur: erreur.code, message: erreur.message }, { status: 403 });
      }
      if (erreur.code === "BLOCAGE_OTA") {
        return json({ erreur: erreur.code, message: erreur.message }, { status: 409 });
      }
      return json({ erreur: erreur.code }, { status: 400 });
    }
    return json({ erreur: "blocage_impossible" }, { status: 500 });
  }
};
