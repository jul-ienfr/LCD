/**
 * Journal Drizzle des commandes HA (spec 008, T017).
 *
 * Sert à deux choses : l'idempotence (`ref`) et la vérification d'effet
 * (`etat_avant` / `etat_apres`). Distinct de `audit_logs`, qui garde la trace
 * légale : ici on garde la trace opérationnelle, courte et technique.
 */

import { and, eq, gte } from "drizzle-orm";

import type {
  CommandesHaJournal,
  OutcomeCommande,
} from "@/application/services/commander-ha";
import type { ProfilHa } from "@/domain/ha/droits";
import { withTenant } from "../client";
import { commandesHa } from "../schema";

export class DrizzleCommandesHaJournal implements CommandesHaJournal {
  async trouverParRef(
    tenantId: string,
    ref: string,
  ): Promise<{ outcome: string } | null> {
    return withTenant(tenantId, async (tx) => {
      const [ligne] = await tx
        .select({ outcome: commandesHa.outcome })
        .from(commandesHa)
        .where(and(eq(commandesHa.tenantId, tenantId), eq(commandesHa.ref, ref)))
        .limit(1);
      return ligne ?? null;
    });
  }

  async enregistrer(input: {
    tenantId: string;
    logementId: string;
    capacite: string;
    cible: string;
    valeur: unknown;
    ref: string;
    acteur: string;
    profil: ProfilHa;
    outcome: OutcomeCommande;
    reason: string;
    etatAvant?: unknown;
    etatApres?: unknown;
  }): Promise<void> {
    await withTenant(input.tenantId, async (tx) => {
      await tx.insert(commandesHa).values({
        tenantId: input.tenantId,
        logementId: input.logementId,
        capacite: input.capacite,
        cible: input.cible,
        valeur: input.valeur as never,
        ref: input.ref,
        acteur: input.acteur,
        profil: input.profil,
        outcome: input.outcome,
        reason: input.reason,
        etatAvant: input.etatAvant as never,
        etatApres: input.etatApres as never,
      });
    });
  }

  async compterDepuis(input: {
    tenantId: string;
    logementId: string;
    capacite: string;
    depuis: Date;
  }): Promise<number> {
    return withTenant(input.tenantId, async (tx) => {
      const lignes = await tx
        .select({ id: commandesHa.id })
        .from(commandesHa)
        .where(
          and(
            eq(commandesHa.tenantId, input.tenantId),
            eq(commandesHa.logementId, input.logementId),
            eq(commandesHa.capacite, input.capacite),
            gte(commandesHa.createdAt, input.depuis),
          ),
        );
      return lignes.length;
    });
  }
}