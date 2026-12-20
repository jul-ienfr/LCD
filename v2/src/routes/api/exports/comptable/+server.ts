/**
 * T512 — Export comptable stable.
 *
 * Journal comptable en partie double (ventes + trésorerie) sur une période,
 * au format CSV versionné. Le schéma de colonnes est figé dans le domaine
 * (`export-comptable.ts`) : toute rupture passe par une nouvelle version.
 *
 * Accès : rôles staff `admin`, `hote`, `comptable` (+ exigence 2FA commune
 * aux exports). Le tenant vient toujours de la session, jamais du client.
 */
import {
  COLONNES_EXPORT_COMPTABLE,
  VERSION_EXPORT_COMPTABLE,
  construireJournalComptable,
  versCellulesLigne,
} from "@/domain/export-comptable";
import { DrizzleFactureRepository } from "@/infrastructure/db/repositories/facture-repository";
import { DrizzlePaiementRepository } from "@/infrastructure/db/repositories/paiement-repository";
import { celluleCsv } from "@/lib/csv";
import { periodeExportDepuisUrl } from "@/lib/server/periode-export";
import { tenantIdDeSession, verifierAccesApi } from "@/lib/server/session";
import { resoudreFiltreZone } from "@/lib/server/filtre-zone";
import type { RequestHandler } from "./$types";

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
  const paiements = await new DrizzlePaiementRepository().listerParMois(
    tenantId,
    periode.debut,
    periode.finIncluse,
    zoneId,
  );

  const journal = construireJournalComptable({
    factures,
    paiements: paiements.map((paiement) => ({
      ref: paiement.ref,
      datePaiement: paiement.datePaiement,
      montantCentimes: paiement.montantCentimes,
      mode: paiement.mode,
      fournisseur: paiement.fournisseur,
      crypto: paiement.crypto,
      type: paiement.type,
      libelle: paiement.reference ?? null,
    })),
  });

  const lignes = [
    [...COLONNES_EXPORT_COMPTABLE],
    ...journal.map((ligne) => versCellulesLigne(ligne).map(String)),
  ];
  const csv = `\uFEFF${lignes
    .map((ligne) => ligne.map(celluleCsv).join(";"))
    .join("\r\n")}`;
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="comptable-v${VERSION_EXPORT_COMPTABLE}-${periode.libelle}.csv"`,
      "cache-control": "private, no-store",
    },
  });
};
