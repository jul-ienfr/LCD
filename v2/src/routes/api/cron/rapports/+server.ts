/**
 * Cron mensuel — rapport statistique PDF envoyé aux admins et hôtes.
 *
 * Sécurité : CRON_SECRET requis ; `?simulation=1` n'envoie rien.
 * Idempotence : un audit `rapport.mensuel.envoi` par mois et destinataire
 * empêche un second envoi si le cron est rejoué.
 */
import { json } from "@sveltejs/kit";
import { and, eq } from "drizzle-orm";
import {
  ajouterJours,
  decalerMois,
  joursDuMois,
} from "@/domain/calendrier";
import { creerEmailSmtp } from "@/infrastructure/adapters/email-smtp";
import { genererRapportStatistiquesPdf } from "@/infrastructure/adapters/pdf-rapport-statistiques";
import { dbAdmin, withTenant } from "@/infrastructure/db/client";
import { auditLogs, tenants } from "@/infrastructure/db/schema";
import { DrizzleUserRepository } from "@/infrastructure/db/repositories/user-repository";
import { cronSecretValide } from "@/lib/cron-secret";
import { env } from "@/lib/env";
import { jourParis } from "@/lib/date-paris";
import { logErreur, logInfo } from "@/lib/logger";
import { cronAvecJournal } from "@/lib/server/cron-journal";
import { chargerRapportStatistiques } from "@/lib/server/rapport-statistiques";
import type { RequestHandler } from "@sveltejs/kit";
import { langueRequeteApi } from "@/lib/server/langue";
import { traductionsApiInterne } from "@/lib/i18n-api-interne";
import { formaterMessage as tf } from "@/lib/i18n/message";

const ACTION_ENVOI = "rapport.mensuel.envoi";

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
  const aujourdHui = url.searchParams.get("date") || jourParis();
  const mois = url.searchParams.get("mois") || decalerMois(aujourdHui.slice(0, 7), -1);
  if (!/^\d{4}-\d{2}$/.test(mois)) {
    return json({ ok: false, erreur: tApi.moisInvalidePoint }, { status: 400 });
  }

  const jours = joursDuMois(mois);
  const premier = jours[0]!;
  const dernier = jours[jours.length - 1]!;
  const periode = {
    debut: premier,
    finIncluse: dernier,
    finExclue: ajouterJours(dernier, 1),
    libelle: mois,
  };

  const espaces = await dbAdmin
    .select()
    .from(tenants)
    .orderBy(tenants.nom);
  let email: ReturnType<typeof creerEmailSmtp> | null = null;
  if (!simulation) {
    try {
      email = creerEmailSmtp();
    } catch {
      return json(
        { ok: false, erreur: tApi.emailDesactiveMalConfigure },
        { status: 503 },
      );
    }
  }
  const utilisateurs = new DrizzleUserRepository();

  let envoyes = 0;
  let ignores = 0;
  const erreurs: string[] = [];

  for (const tenant of espaces) {
    if (tenant.statut !== "actif") continue;
    try {
      const rapport = await chargerRapportStatistiques({
        tenantId: tenant.id,
        periode,
      });
      const pdf = await genererRapportStatistiquesPdf(rapport);

      const destinataires = new Map<string, string>();
      for (const role of ["admin", "hote"] as const) {
        const comptes = await utilisateurs.listerParRole(tenant.id, role);
        for (const compte of comptes) {
          if (compte.email) destinataires.set(compte.email, compte.name);
        }
      }

      for (const [destinataire, nom] of destinataires) {
        const ref = `${mois}:${destinataire}`;
        const [deja] = await withTenant(tenant.id, (tx) =>
          tx
            .select({ id: auditLogs.id })
            .from(auditLogs)
            .where(
              and(
                eq(auditLogs.tenantId, tenant.id),
                eq(auditLogs.action, ACTION_ENVOI),
                eq(auditLogs.ref, ref),
              ),
            )
            .limit(1),
        );
        if (deja) {
          ignores += 1;
          continue;
        }
        if (simulation || !email) {
          envoyes += 1;
          continue;
        }

        await email.envoyer({
          to: destinataire,
          subject: tf(tApi.rapportStatistiquesSujet, { mois }, langue),
          text: tf(
            tApi.rapportStatistiquesCorps,
            { nom, mois, tenant: tenant.nom },
            langue,
          ),
          attachments: [
            {
              filename: `rapport-statistiques-${mois}.pdf`,
              content: pdf,
              contentType: "application/pdf",
            },
          ],
        });
        await withTenant(tenant.id, (tx) =>
          tx.insert(auditLogs).values({
            tenantId: tenant.id,
            qui: "cron",
            action: ACTION_ENVOI,
            cible: destinataire,
            ref,
            payload: { mois, simulation: false },
          }),
        );
        envoyes += 1;
      }
    } catch (erreur) {
      const message = erreur instanceof Error ? erreur.message : String(erreur);
      erreurs.push(`${tenant.slug}: ${message}`);
      logErreur("cronRapports.tenant", erreur, { tenantId: tenant.id });
    }
  }

  logInfo("cronRapports.fin", {
    mois,
    simulation,
    envoyes,
    ignores,
    erreurs: erreurs.length,
  });
  return json({
    ok: true,
    mois,
    simulation,
    envoyes,
    ignores,
    erreurs,
  });
}

export const GET: RequestHandler = cronAvecJournal(
  "rapports-mensuels",
  ({ request, url }) => executer(request, url),
  { statutsIgnores: [503] },
);
export const POST: RequestHandler = cronAvecJournal(
  "rapports-mensuels",
  ({ request, url }) => executer(request, url),
  { statutsIgnores: [503] },
);
