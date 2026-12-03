/**
 * Dépôt des derniers états HA connus (spec 008, T026).
 *
 * `upsert` ne remplace que si la constatation est plus récente : un webhook
 * arrivé dans le désordre ne doit pas faire reculer l'affichage.
 */

import { and, eq } from "drizzle-orm";

import { doitRemplacer } from "@/domain/ha/fraicheur";
import { withTenant } from "../client";
import { etatsHa } from "../schema";

export interface EtatHa {
  logementId: string;
  cible: string;
  capacite: string;
  valeur: unknown;
  constateLe: string;
  pousseLe: string;
  source: string;
}

function versEtat(row: typeof etatsHa.$inferSelect): EtatHa {
  return {
    logementId: row.logementId,
    cible: row.cible,
    capacite: row.capacite,
    valeur: row.valeur,
    constateLe: row.constateLe.toISOString(),
    pousseLe: row.pousseLe.toISOString(),
    source: row.source,
  };
}

export interface EtatsHaRepository {
  upsert(input: {
    tenantId: string;
    logementId: string;
    cible: string;
    capacite: string;
    valeur: unknown;
    constateLe: string;
    source?: string;
  }): Promise<{ ecrit: boolean }>;
  listerPourLogement(tenantId: string, logementId: string): Promise<EtatHa[]>;
}

export class DrizzleEtatsHaRepository implements EtatsHaRepository {
  async upsert(input: {
    tenantId: string;
    logementId: string;
    cible: string;
    capacite: string;
    valeur: unknown;
    constateLe: string;
    source?: string;
  }): Promise<{ ecrit: boolean }> {
    return withTenant(input.tenantId, async (tx) => {
      const [existant] = await tx
        .select({ constateLe: etatsHa.constateLe })
        .from(etatsHa)
        .where(
          and(
            eq(etatsHa.tenantId, input.tenantId),
            eq(etatsHa.logementId, input.logementId),
            eq(etatsHa.cible, input.cible),
          ),
        )
        .limit(1);

      if (!doitRemplacer(existant?.constateLe.toISOString() ?? null, input.constateLe)) {
        return { ecrit: false };
      }

      await tx
        .insert(etatsHa)
        .values({
          tenantId: input.tenantId,
          logementId: input.logementId,
          cible: input.cible,
          capacite: input.capacite,
          valeur: input.valeur as never,
          constateLe: new Date(input.constateLe),
          source: input.source ?? "webhook",
        })
        .onConflictDoUpdate({
          target: [etatsHa.tenantId, etatsHa.logementId, etatsHa.cible],
          set: {
            capacite: input.capacite,
            valeur: input.valeur as never,
            constateLe: new Date(input.constateLe),
            pousseLe: new Date(),
            source: input.source ?? "webhook",
          },
        });
      return { ecrit: true };
    });
  }

  async listerPourLogement(
    tenantId: string,
    logementId: string,
  ): Promise<EtatHa[]> {
    return withTenant(tenantId, async (tx) => {
      const rows = await tx
        .select()
        .from(etatsHa)
        .where(
          and(
            eq(etatsHa.tenantId, tenantId),
            eq(etatsHa.logementId, logementId),
          ),
        );
      return rows.map(versEtat);
    });
  }
}
