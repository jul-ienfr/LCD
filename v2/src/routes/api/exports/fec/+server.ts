/**
 * FR-052 — Export FEC (fichier des écritures comptables).
 *
 * Produit le FEC sur un mois (par défaut le mois courant) à partir du journal
 * comptable en partie double (ventes + trésorerie). Format officiel à 18
 * colonnes, séparateur pipe, UTF-8 avec BOM, nom `<SIREN>FEC<AAAAMMJJ>.txt`
 * comme attendu par les outils de l'expert-comptable.
 *
 * Accès : rôles staff `admin`, `hote`, `comptable` (2FA commune aux exports).
 * Le tenant vient toujours de la session.
 */
import { joursDuMois, moisCourant, moisValide } from "@/domain/calendrier";
import { construireJournalComptable } from "@/domain/export-comptable";
import { serialiserFec, versLignesFec } from "@/domain/fec";
import { DrizzleFactureRepository } from "@/infrastructure/db/repositories/facture-repository";
import { DrizzlePaiementRepository } from "@/infrastructure/db/repositories/paiement-repository";
import { DrizzleTenantRepository } from "@/infrastructure/db/repositories/tenant-repository";
import { tenantIdDeSession, verifierAccesApi } from "@/lib/server/session";
import { resoudreFiltreZone } from "@/lib/server/filtre-zone";
import type { RequestHandler } from "./$types";
import { langueRequeteApi } from "@/lib/server/langue";
import { traductionsApiInterne } from "@/lib/i18n-api-interne";

export const GET: RequestHandler = async ({ locals, url, request, cookies }) => {
  const langue = langueRequeteApi({ request, url, cookies });
  const tApi = traductionsApiInterne(langue);
  const session = locals.session;
  const refus = verifierAccesApi(session, ["admin", "hote", "comptable"]);
  if (refus) return refus;

  const moisParam = url.searchParams.get("mois");
  const mois = moisParam && moisValide(moisParam) ? moisParam : moisCourant();
  const jours = joursDuMois(mois);
  const premier = jours[0];
  const dernier = jours[jours.length - 1];
  if (!premier || !dernier) {
    return new Response(tApi.moisInvalide, { status: 400 });
  }

  const tenantId = tenantIdDeSession(session!);
  const { zoneId } = await resoudreFiltreZone(url, tenantId);
  const [factures, paiements, tenant] = await Promise.all([
    new DrizzleFactureRepository().listerParMois(
      tenantId,
      premier,
      dernier,
      zoneId,
    ),
    new DrizzlePaiementRepository().listerParMois(
      tenantId,
      premier,
      dernier,
      zoneId,
    ),
    new DrizzleTenantRepository().trouver(tenantId),
  ]);

  const journal = construireJournalComptable({
    factures,
    paiements: paiements.map((paiement) => ({
      ref: paiement.ref,
      datePaiement: paiement.datePaiement,
      montantCentimes: paiement.montantCentimes,
      mode: paiement.mode,
      type: paiement.type,
      libelle: paiement.reference ?? null,
    })),
  });

  const contenu = `﻿${serialiserFec(versLignesFec(journal))}`;
  const siren = tenant?.siren?.replace(/\s/gu, "") || "SIREN";
  const finDePeriode = dernier.replaceAll("-", "");

  return new Response(contenu, {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "content-disposition": `attachment; filename="${siren}FEC${finDePeriode}.txt"`,
      "cache-control": "private, no-store",
    },
  });
};
