/**
 * Export de la configuration d'un espace (spec 006, FR-059).
 *
 * Produit un fichier JSON autonome, réimportable sur une autre installation :
 * réglages seulement, jamais de données ni de secrets (voir
 * `@/lib/server/configuration-portable` pour la liste exacte de ce qui est
 * exclu). Réservé aux rôles qui administrent l'espace ; l'action est tracée
 * dans le journal d'audit.
 */
import { logAudit } from "@/lib/server/audit";
import { exporterConfiguration } from "@/lib/server/configuration-portable";
import { nomFichierConfiguration } from "@/domain/configuration-portable";
import { logErreur } from "@/lib/logger";
import { tenantIdDeSession, verifierAccesApi } from "@/lib/server/session";
import type { RequestHandler } from "./$types";
import { langueRequete } from "@/lib/server/langue";
import { traductionsApiInterne } from "@/lib/i18n-api-interne";

export const GET: RequestHandler = async (event) => {
  const langue = langueRequete(event);
  const tApi = traductionsApiInterne(langue);
  const session = event.locals.session;
  const refus = verifierAccesApi(session, ["admin", "hote"]);
  if (refus) return refus;

  const tenantId = tenantIdDeSession(session!);

  try {
    const configuration = await exporterConfiguration(tenantId);
    const slug = configuration.source?.slug ?? "espace";

    await logAudit(event, {
      action: "configuration.exporter",
      cible: tenantId,
      payload: {
        logements: configuration.logements.length,
        zones: configuration.zones.length,
        fiscal: configuration.fiscal !== null,
      },
    });

    return new Response(`${JSON.stringify(configuration, null, 2)}\n`, {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${nomFichierConfiguration(slug)}"`,
        "Cache-Control": "no-store",
        "X-Robots-Tag": "noindex, nofollow, noarchive",
      },
    });
  } catch (erreur) {
    logErreur("api.exports.configuration", erreur, { tenantId });
    return new Response(tApi.exportConfigurationImpossible, { status: 500 });
  }
};
