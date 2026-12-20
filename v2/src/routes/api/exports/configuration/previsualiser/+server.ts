/**
 * Import de configuration (spec 006, FR-059) — prévisualisation.
 *
 * Reçoit un fichier exporté sur une autre installation et renvoie ce que
 * l'import **changerait**, sans rien écrire. L'écriture passe par la page
 * `/hote/reglages-groupe/importer`, après confirmation explicite (FR-039).
 *
 * Contrat fermé :
 *  - corps trop gros (> 2 Mo) → 413 : une configuration n'est pas un dump ;
 *  - JSON invalide ou format inconnu → 400 avec la liste des erreurs ;
 *  - fichier valide → 200 `{ ok: true, diff }` ;
 *  - aucune écriture ici, même en cas de succès.
 */
import { validerConfiguration } from "@/domain/configuration-portable";
import { previsualiserImport } from "@/lib/server/configuration-portable";
import { logErreur } from "@/lib/logger";
import { langueRequete } from "@/lib/server/langue";
import { traductionsPlanningImport } from "@/lib/i18n-planning-import";
import { tenantIdDeSession, verifierAccesApi } from "@/lib/server/session";
import type { RequestHandler } from "./$types";
import { traductionsApiInterne } from "@/lib/i18n-api-interne";

/** Une configuration reste un fichier de réglages : 2 Mo suffisent largement. */
export const _TAILLE_MAX_OCTETS = 2 * 1024 * 1024;

export const POST: RequestHandler = async (event) => {
  const langue = langueRequete(event);
  const tApi = traductionsApiInterne(langue);
  const { request, locals } = event;
  const t = traductionsPlanningImport(langueRequete(event));
  const session = locals.session;
  const refus = verifierAccesApi(session, ["admin", "hote"]);
  if (refus) return refus;

  const tenantId = tenantIdDeSession(session!);

  const annonce = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(annonce) && annonce > _TAILLE_MAX_OCTETS) {
    return Response.json(
      { ok: false, erreurs: [t.msgFichierTropGrand] },
      { status: 413 },
    );
  }

  let brut: unknown;
  try {
    const texte = await request.text();
    if (texte.length > _TAILLE_MAX_OCTETS) {
      return Response.json(
        { ok: false, erreurs: [t.msgFichierTropGrand] },
        { status: 413 },
      );
    }
    brut = JSON.parse(texte);
  } catch {
    return Response.json(
      { ok: false, erreurs: [tApi.fichierJsonInvalide] },
      { status: 400 },
    );
  }

  const validation = validerConfiguration(brut);
  if (!validation.ok || !validation.valeur) {
    return Response.json(
      { ok: false, erreurs: validation.erreurs, avertissements: validation.avertissements },
      { status: 400 },
    );
  }

  try {
    const diff = await previsualiserImport(tenantId, validation.valeur);
    return Response.json(
      {
        ok: true,
        avertissements: validation.avertissements,
        fichier: {
          source: validation.valeur.source,
          exporteLe: validation.valeur.exporteLe,
          logements: validation.valeur.logements.length,
          zones: validation.valeur.zones.length,
        },
        diff,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (erreur) {
    logErreur("api.exports.configuration.previsualiser", erreur, { tenantId });
    return Response.json(
      { ok: false, erreurs: [tApi.previsualisationImpossible] },
      { status: 500 },
    );
  }
};
