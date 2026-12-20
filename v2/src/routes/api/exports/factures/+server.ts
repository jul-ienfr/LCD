import { DrizzleFactureRepository } from "@/infrastructure/db/repositories/facture-repository";
import { celluleCsv } from "@/lib/csv";
import { periodeExportDepuisUrl } from "@/lib/server/periode-export";
import { tenantIdDeSession, verifierAccesApi } from "@/lib/server/session";
import { resoudreFiltreZone } from "@/lib/server/filtre-zone";
import type { RequestHandler } from "./$types";

function euros(centimes: number): string {
  return (centimes / 100).toFixed(2).replace(".", ",");
}

export const GET: RequestHandler = async ({ locals, url }) => {
  const session = locals.session;
  const refus = verifierAccesApi(session, ["admin", "hote", "comptable"]);
  if (refus) return refus;

  const periode = periodeExportDepuisUrl(url);

  const tenantId = tenantIdDeSession(session!);
  const { zoneId } = await resoudreFiltreZone(url, tenantId);
  const factures = await new DrizzleFactureRepository().listerParMois(
    tenantId,
    periode.debut,
    periode.finIncluse,
    zoneId,
  );
  const lignes = [
    ["numero", "date_emission", "client", "email", "ht_eur", "tva_eur", "taxe_sejour_eur", "ttc_eur", "statut"],
    ...factures.map((f) => [
      f.numero,
      f.dateEmission,
      f.clientNom,
      f.clientEmail ?? "",
      euros(f.montantHtCentimes),
      euros(f.tvaCentimes),
      euros(f.taxeSejourCentimes),
      euros(f.montantTtcCentimes),
      f.statut,
    ]),
  ];

  const csv = `\uFEFF${lignes.map((ligne) => ligne.map(celluleCsv).join(";")).join("\r\n")}`;
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="factures-${periode.libelle}.csv"`,
      "cache-control": "private, no-store",
    },
  });
};
