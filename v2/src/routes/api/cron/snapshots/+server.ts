/**
 * Cron quotidien — snapshots des KPI globaux par tenant.
 *
 * Calcule les indicateurs de la veille (ou `?date=AAAA-MM-JJ`) et les fige
 * dans `statistiques_snapshots`. Idempotent par (tenant, date, kpi).
 */
import { json } from "@sveltejs/kit";
import { ajouterJours } from "@/domain/calendrier";
import { dbAdmin } from "@/infrastructure/db/client";
import { tenants } from "@/infrastructure/db/schema";
import { DrizzleStatistiquesSnapshotsRepository } from "@/infrastructure/db/repositories/statistiques-snapshots-repository";
import { cronSecretValide } from "@/lib/cron-secret";
import { env } from "@/lib/env";
import { jourParis } from "@/lib/date-paris";
import { logErreur, logInfo } from "@/lib/logger";
import { cronAvecJournal } from "@/lib/server/cron-journal";
import { chargerRapportStatistiques } from "@/lib/server/rapport-statistiques";
import type { RequestHandler } from "@sveltejs/kit";
import { langueRequeteApi } from "@/lib/server/langue";
import { traductionsApiInterne } from "@/lib/i18n-api-interne";

async function executer(request: Request, url: URL) {
  const langue = langueRequeteApi({ request, url });
  const tApi = traductionsApiInterne(langue);
  if (!env.CRON_SECRET) {
    return json(
      { ok: false, erreur: tApi.cronSecretNonConfigure },
      { status: 503 },
    );
  }
  if (!cronSecretValide(request.headers.get("authorization"), env.CRON_SECRET)) {
    return json({ ok: false, erreur: tApi.nonAutorise }, { status: 401 });
  }
  if (!dbAdmin) {
    return json(
      { ok: false, erreur: tApi.baseAdminIndisponible },
      { status: 503 },
    );
  }

  const simulation = url.searchParams.get("simulation") === "1";
  const date = url.searchParams.get("date") || ajouterJours(jourParis(), -1);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return json({ ok: false, erreur: tApi.dateInvalide }, { status: 400 });
  }
  const finExclue = ajouterJours(date, 1);

  const espaces = await dbAdmin
    .select()
    .from(tenants)
    .orderBy(tenants.nom);
  const snapshots = new DrizzleStatistiquesSnapshotsRepository();
  let ecrits = 0;
  const erreurs: string[] = [];

  for (const tenant of espaces) {
    if (tenant.statut !== "actif") continue;
    try {
      const rapport = await chargerRapportStatistiques({
        tenantId: tenant.id,
        periode: {
          debut: date,
          finIncluse: date,
          finExclue,
          libelle: date,
        },
      });
      const kpis: Record<string, number> = {
        logements: rapport.global.logements,
        nuits_vendues: rapport.global.nuitsVendues,
        nuits_disponibles: rapport.global.nuitsDisponibles,
        ca_total_centimes: rapport.global.caTotalCentimes,
        net_centimes: rapport.global.netCentimes,
      };
      if (rapport.global.tauxOccupation !== null) {
        kpis.taux_occupation_bp = Math.round(
          rapport.global.tauxOccupation * 10_000,
        );
      }
      if (rapport.global.adrCentimes !== null) {
        kpis.adr_centimes = rapport.global.adrCentimes;
      }
      if (rapport.global.revparCentimes !== null) {
        kpis.revpar_centimes = rapport.global.revparCentimes;
      }
      if (!simulation) {
        await snapshots.enregistrer(tenant.id, date, kpis);
      }
      ecrits += 1;
    } catch (erreur) {
      const message = erreur instanceof Error ? erreur.message : String(erreur);
      erreurs.push(`${tenant.slug}: ${message}`);
      logErreur("cronSnapshots.tenant", erreur, { tenantId: tenant.id });
    }
  }

  logInfo("cronSnapshots.fin", {
    date,
    simulation,
    ecrits,
    erreurs: erreurs.length,
  });
  return json({ ok: true, date, simulation, ecrits, erreurs });
}

export const GET: RequestHandler = cronAvecJournal(
  "snapshots-statistiques",
  ({ request, url }) => executer(request, url),
  { statutsIgnores: [503] },
);
export const POST: RequestHandler = cronAvecJournal(
  "snapshots-statistiques",
  ({ request, url }) => executer(request, url),
  { statutsIgnores: [503] },
);
