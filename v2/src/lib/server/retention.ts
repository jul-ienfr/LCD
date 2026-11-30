/**
 * Purges de rétention bornée (spec 006, FR-015/FR-016/FR-053).
 *
 * Dix familles, une fonction SQL bornée chacune (migrations 0108/0109/0110
 * et 0117, SECURITY DEFINER : les tables sous RLS ne sont jamais supprimées
 * par un DELETE applicatif direct). Une purge qui échoue ne bloque pas les
 * autres : chaque famille est isolée, l'échec est tracé et remonté dans
 * `echecs`. Les dépenses suppriment aussi leur justificatif externe avant la
 * ligne SQL, sans perdre la clé tant que le fichier n'a pas été effacé.
 *
 * Appelé par le cron `/api/cron/verifier-taches` et par le planificateur
 * in-process : idempotent, un double passage ne supprime rien de plus.
 */

import { sql } from "drizzle-orm";
import {
  RETENTION_DEPENSES_MOIS,
  RETENTION_EVENEMENTS_CANAL_JOURS,
  RETENTION_EXECUTIONS_AUTOMATISATION_JOURS,
  RETENTION_JOBS_OUTBOX_JOURS,
  RETENTION_JOURNAUX_APPLICATIFS_JOURS,
  RETENTION_LIVRAISONS_WEBHOOK_JOURS,
  RETENTION_POINTAGES_MOIS,
  RETENTION_TENTATIVES_CONNEXION_JOURS,
  RETENTION_VALIDATIONS_MOIS,
} from "@/domain/retention";
import { db } from "@/infrastructure/db/client";
import { env } from "@/lib/env";
import { logErreur, logInfo } from "@/lib/logger";
import { stockageFichiers } from "./stockage";

export interface ResultatPurgesRetention {
  audit: number;
  evenementsCanal: number;
  livraisonsWebhook: number;
  executionsAutomatisation: number;
  tentativesConnexion: number;
  journauxApplicatifs: number;
  jobsOutbox: number;
  depenses: number;
  pointages: number;
  validations: number;
  /** Tables ou fichiers dont la purge a échoué (les autres ont tourné). */
  echecs: string[];
}

export interface ResultatPurgeFamille {
  supprimees: number;
  /** Échecs partiels : les lignes correctement purgées restent comptées. */
  echecs?: string[];
}

/** Purge d'une famille : durée → lignes supprimées (jours ou mois). */
export type PurgeRetention = (
  retention: number,
) => Promise<number | ResultatPurgeFamille>;

export interface PurgesRetentionInjectees {
  audit?: PurgeRetention;
  evenementsCanal?: PurgeRetention;
  livraisonsWebhook?: PurgeRetention;
  executionsAutomatisation?: PurgeRetention;
  tentativesConnexion?: PurgeRetention;
  journauxApplicatifs?: PurgeRetention;
  jobsOutbox?: PurgeRetention;
  depenses?: PurgeRetention;
  pointages?: PurgeRetention;
  validations?: PurgeRetention;
}

async function compter(lignes: unknown): Promise<number> {
  return Number((lignes as { supprimees: number }[])[0]?.supprimees ?? 0);
}

async function purgerAuditLogs(jours: number): Promise<number> {
  return compter(
    await db.execute(sql`select purger_audit_logs(${jours}) as supprimees`),
  );
}

async function purgerEvenementsCanal(jours: number): Promise<number> {
  return compter(
    await db.execute(
      sql`select purger_evenements_canal(${jours}) as supprimees`,
    ),
  );
}

async function purgerLivraisonsWebhook(jours: number): Promise<number> {
  return compter(
    await db.execute(
      sql`select purger_livraisons_webhook(${jours}) as supprimees`,
    ),
  );
}

async function purgerExecutionsAutomatisation(jours: number): Promise<number> {
  return compter(
    await db.execute(
      sql`select purger_executions_automatisation(${jours}) as supprimees`,
    ),
  );
}

async function purgerTentativesConnexion(jours: number): Promise<number> {
  return compter(
    await db.execute(
      sql`select purger_tentatives_connexion(${jours}) as supprimees`,
    ),
  );
}

async function purgerJournauxApplicatifs(jours: number): Promise<number> {
  return compter(
    await db.execute(
      sql`select purger_journaux_applicatifs(${jours}) as supprimees`,
    ),
  );
}

async function purgerJobsOutbox(jours: number): Promise<number> {
  return compter(
    await db.execute(sql`select purger_jobs_outbox(${jours}) as supprimees`),
  );
}

async function purgerPointagesRgpd(mois: number): Promise<number> {
  return compter(
    await db.execute(sql`select purger_pointages_rgpd(${mois}) as supprimees`),
  );
}

async function purgerValidationsRgpd(mois: number): Promise<number> {
  return compter(
    await db.execute(
      sql`select purger_validations_rgpd(${mois}) as supprimees`,
    ),
  );
}

/** Lot borné : la clé du fichier reste en base jusqu'à sa suppression. */
export const LOT_PURGE_DEPENSES = 200;

interface DepenseRgpdExpiree {
  id: string;
  tenantId: string;
  justificatifCle: string | null;
}

export interface DependancesPurgeDepenses {
  lister?: (
    mois: number,
    limite: number,
  ) => Promise<DepenseRgpdExpiree[]>;
  supprimer?: (ids: string[]) => Promise<number>;
  supprimerFichier?: (cle: string) => Promise<void>;
  marquerEchec?: (id: string) => Promise<void>;
}

async function listerDepensesRgpdExpirees(
  mois: number,
  limite: number,
): Promise<DepenseRgpdExpiree[]> {
  const lignes = await db.execute(
    sql`select id, tenant_id as "tenantId", justificatif_cle as "justificatifCle"
        from lister_depenses_rgpd_expirees(${mois}, ${limite})`,
  );
  return lignes as unknown as DepenseRgpdExpiree[];
}

async function supprimerDepensesRgpd(ids: string[]): Promise<number> {
  return compter(
    await db.execute(
      sql`select purger_depenses_rgpd(${JSON.stringify(ids)}::jsonb) as supprimees`,
    ),
  );
}

async function marquerEchecPurgeDepense(id: string): Promise<void> {
  await db.execute(
    sql`select marquer_echec_purge_depense_rgpd(${id}::uuid) as marquees`,
  );
}

/**
 * Purge des dépenses : fichier d'abord, ligne ensuite. Si un stockage externe
 * échoue, la ligne concernée est conservée pour être retentée au prochain
 * passage ; les autres lignes continuent d'être purgées.
 */
export async function purgerDepensesRgpd(
  mois: number,
  dependances: DependancesPurgeDepenses = {},
): Promise<ResultatPurgeFamille> {
  const lister = dependances.lister ?? listerDepensesRgpdExpirees;
  const supprimer = dependances.supprimer ?? supprimerDepensesRgpd;
  const supprimerFichier =
    dependances.supprimerFichier ??
    ((cle: string) => stockageFichiers().delete(cle));
  const marquerEchec = dependances.marquerEchec ?? marquerEchecPurgeDepense;
  const depenses = await lister(mois, LOT_PURGE_DEPENSES);
  const ids: string[] = [];
  const echecs = new Set<string>();

  for (const depense of depenses) {
    if (depense.justificatifCle) {
      try {
        await supprimerFichier(depense.justificatifCle);
      } catch (erreur) {
        echecs.add("depenses.justificatifs");
        logErreur("retention.purgeJustificatif", erreur, {
          table: "depenses",
          tenantId: depense.tenantId,
          depenseId: depense.id,
        });
        try {
          await marquerEchec(depense.id);
        } catch (erreurMarquage) {
          logErreur("retention.marquerEchecJustificatif", erreurMarquage, {
            table: "depenses",
            tenantId: depense.tenantId,
            depenseId: depense.id,
          });
        }
        continue;
      }
    }
    ids.push(depense.id);
  }

  if (ids.length === 0) {
    return { supprimees: 0, echecs: [...echecs] };
  }
  const supprimees = await supprimer(ids);
  return { supprimees, echecs: [...echecs] };
}

export async function purgerRetentions(
  injectees: PurgesRetentionInjectees = {},
): Promise<ResultatPurgesRetention> {
  const familles: {
    cle: keyof Omit<ResultatPurgesRetention, "echecs">;
    table: string;
    purge: PurgeRetention;
    retention: number;
    unite: "jours" | "mois";
  }[] = [
    {
      cle: "audit",
      table: "audit_logs",
      purge: injectees.audit ?? purgerAuditLogs,
      retention: env.AUDIT_RETENTION_JOURS,
      unite: "jours",
    },
    {
      cle: "evenementsCanal",
      table: "evenements_canal",
      purge: injectees.evenementsCanal ?? purgerEvenementsCanal,
      retention: RETENTION_EVENEMENTS_CANAL_JOURS,
      unite: "jours",
    },
    {
      cle: "livraisonsWebhook",
      table: "webhook_deliveries",
      purge: injectees.livraisonsWebhook ?? purgerLivraisonsWebhook,
      retention: RETENTION_LIVRAISONS_WEBHOOK_JOURS,
      unite: "jours",
    },
    {
      cle: "executionsAutomatisation",
      table: "executions_automatisation",
      purge: injectees.executionsAutomatisation ?? purgerExecutionsAutomatisation,
      retention: RETENTION_EXECUTIONS_AUTOMATISATION_JOURS,
      unite: "jours",
    },
    {
      cle: "tentativesConnexion",
      table: "tentatives_connexion",
      purge: injectees.tentativesConnexion ?? purgerTentativesConnexion,
      retention: RETENTION_TENTATIVES_CONNEXION_JOURS,
      unite: "jours",
    },
    {
      cle: "journauxApplicatifs",
      table: "journaux_applicatifs",
      purge: injectees.journauxApplicatifs ?? purgerJournauxApplicatifs,
      retention: RETENTION_JOURNAUX_APPLICATIFS_JOURS,
      unite: "jours",
    },
    {
      cle: "jobsOutbox",
      table: "jobs_outbox",
      purge: injectees.jobsOutbox ?? purgerJobsOutbox,
      retention: RETENTION_JOBS_OUTBOX_JOURS,
      unite: "jours",
    },
    {
      cle: "depenses",
      table: "depenses",
      purge: injectees.depenses ?? purgerDepensesRgpd,
      retention: RETENTION_DEPENSES_MOIS,
      unite: "mois",
    },
    {
      cle: "pointages",
      table: "missions",
      purge: injectees.pointages ?? purgerPointagesRgpd,
      retention: RETENTION_POINTAGES_MOIS,
      unite: "mois",
    },
    {
      cle: "validations",
      table: "missions / preuves_intervention_transitions",
      purge: injectees.validations ?? purgerValidationsRgpd,
      retention: RETENTION_VALIDATIONS_MOIS,
      unite: "mois",
    },
  ];

  const resultat: ResultatPurgesRetention = {
    audit: 0,
    evenementsCanal: 0,
    livraisonsWebhook: 0,
    executionsAutomatisation: 0,
    tentativesConnexion: 0,
    journauxApplicatifs: 0,
    jobsOutbox: 0,
    depenses: 0,
    pointages: 0,
    validations: 0,
    echecs: [],
  };

  for (const famille of familles) {
    try {
      const retour = await famille.purge(famille.retention);
      const supprimees =
        typeof retour === "number" ? retour : retour.supprimees;
      resultat[famille.cle] = supprimees;
      if (typeof retour !== "number") {
        for (const echec of retour.echecs ?? []) {
          if (!resultat.echecs.includes(echec)) resultat.echecs.push(echec);
        }
      }
      if (supprimees > 0) {
        logInfo("retention.purge", {
          table: famille.table,
          supprimees,
          retention: famille.retention,
          unite: famille.unite,
        });
      }
    } catch (erreur) {
      resultat.echecs.push(famille.table);
      logErreur("retention.purge", erreur, { table: famille.table });
    }
  }

  return resultat;
}
