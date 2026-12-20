import { LIBELLES_MODE_PAIEMENT } from "@/domain/paiement";
import type { Facture } from "@/domain/facture";
import { DrizzleFactureRepository } from "@/infrastructure/db/repositories/facture-repository";
import { DrizzlePaiementRepository } from "@/infrastructure/db/repositories/paiement-repository";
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
  const paiements = await new DrizzlePaiementRepository().listerParMois(
    tenantId,
    periode.debut,
    periode.finIncluse,
    zoneId,
  );
  const factures = new Map(
    (
      await Promise.all(
        [...new Set(paiements.map((paiement) => paiement.factureId))]
          .filter((id): id is string => id !== null)
          .map((id) => new DrizzleFactureRepository().trouver(tenantId, id)),
      )
    )
      .filter((facture): facture is Facture => facture !== null)
      .map((facture) => [facture.id, facture]),
  );

  const lignes = [
    ["date_paiement", "facture", "client", "mode", "reference", "montant_eur"],
    ...paiements.map((paiement) => {
      const facture = factures.get(paiement.factureId ?? "");
      return [
        paiement.datePaiement,
        facture?.numero ?? paiement.factureId,
        facture?.clientNom ?? "",
        LIBELLES_MODE_PAIEMENT[paiement.mode],
        paiement.reference ?? paiement.ref,
        euros(paiement.montantCentimes),
      ];
    }),
  ];

  const csv = `\uFEFF${lignes.map((ligne) => ligne.map(celluleCsv).join(";")).join("\r\n")}`;
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="paiements-${periode.libelle}.csv"`,
      "cache-control": "private, no-store",
    },
  });
};
