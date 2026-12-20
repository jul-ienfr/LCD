/**
 * PDF du rapport statistique de la période, pour le staff.
 * Même périmètre et même période que `/hote/rapports`.
 */
import { filtrerParPerimetre } from "@/domain/perimetre";
import { genererRapportStatistiquesPdf } from "@/infrastructure/adapters/pdf-rapport-statistiques";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { chargerRapportStatistiques } from "@/lib/server/rapport-statistiques";
import { periodeExportDepuisUrl } from "@/lib/server/periode-export";
import { perimetreDeSession } from "@/lib/server/perimetre";
import { tenantIdDeSession, verifierAccesApi } from "@/lib/server/session";
import { resoudreFiltreZone } from "@/lib/server/filtre-zone";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ locals, url }) => {
  const session = locals.session;
  const refus = verifierAccesApi(session, ["admin", "hote", "comptable"]);
  if (refus) return refus;

  const tenantId = tenantIdDeSession(session!);
  const { zoneId } = await resoudreFiltreZone(url, tenantId);
  const perimetre = await perimetreDeSession(session!, tenantId);
  const logements = filtrerParPerimetre(
    perimetre,
    await new DrizzleLogementRepository().listerParTenant(tenantId, zoneId),
  );
  const periode = periodeExportDepuisUrl(url);
  const rapport = await chargerRapportStatistiques({
    tenantId,
    periode,
    zoneId,
    logementIds: new Set(logements.map((logement) => logement.id)),
  });
  const pdf = await genererRapportStatistiquesPdf(rapport);

  return new Response(pdf as BodyInit, {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="rapport-statistiques-${periode.libelle}.pdf"`,
      "cache-control": "private, no-store",
    },
  });
};
