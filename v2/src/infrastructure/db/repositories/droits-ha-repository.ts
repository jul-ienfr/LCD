/**
 * Dépôt Drizzle des droits Home Assistant — spec 008, T011.
 *
 * Toutes les lectures passent par `withTenant()` : la RLS filtre par
 * `app.tenant_id`. Un droit d'un autre tenant reste inatteignable même si son
 * `logement_id` est deviné.
 */

import { and, eq } from "drizzle-orm";

import type {
  CreerDroitData,
  DroitsHaRepository,
} from "@/application/ports/droits-ha-repository";
import type { DroitHa, ProfilHa } from "@/domain/ha/droits";
import { withTenant } from "../client";
import { droitsHa } from "../schema";

function versDomaine(row: typeof droitsHa.$inferSelect): DroitHa {
  return {
    profil: row.profil as ProfilHa,
    niveau: row.niveau as "lecture" | "action",
    capacite: row.capacite,
    cible: row.cible,
  };
}

export class DrizzleDroitsHaRepository implements DroitsHaRepository {
  async lister(
    tenantId: string,
    logementId: string,
    profil: ProfilHa,
  ): Promise<DroitHa[]> {
    return withTenant(tenantId, async (tx) => {
      const lignes = await tx
        .select()
        .from(droitsHa)
        .where(
          and(
            eq(droitsHa.tenantId, tenantId),
            eq(droitsHa.logementId, logementId),
            eq(droitsHa.profil, profil),
            eq(droitsHa.actif, true),
          ),
        );
      return lignes.map(versDomaine);
    });
  }

  async listerParLogement(tenantId: string, logementId: string): Promise<DroitHa[]> {
    return withTenant(tenantId, async (tx) => {
      const lignes = await tx
        .select()
        .from(droitsHa)
        .where(
          and(
            eq(droitsHa.tenantId, tenantId),
            eq(droitsHa.logementId, logementId),
            eq(droitsHa.actif, true),
          ),
        );
      return lignes.map(versDomaine);
    });
  }

  async enregistrer(tenantId: string, data: CreerDroitData): Promise<DroitHa> {
    return withTenant(tenantId, async (tx) => {
      const [ligne] = await tx
        .insert(droitsHa)
        .values({
          tenantId,
          logementId: data.logementId,
          profil: data.profil,
          niveau: data.niveau ?? "action",
          capacite: data.capacite,
          cible: data.cible,
          limites: data.limites ?? {},
          source: data.source,
          actif: true,
        })
        // Rejouer met à jour au lieu d'échouer sur l'index unique.
        .onConflictDoUpdate({
          target: [
            droitsHa.logementId,
            droitsHa.profil,
            droitsHa.capacite,
            droitsHa.cible,
          ],
          set: {
            niveau: data.niveau ?? "action",
            limites: data.limites ?? {},
            source: data.source,
            actif: true,
            updatedAt: new Date(),
          },
        })
        .returning();
      return versDomaine(ligne!);
    });
  }

  async supprimer(
    tenantId: string,
    logementId: string,
    profil: ProfilHa,
    capacite: string,
    cible: string,
  ): Promise<boolean> {
    return withTenant(tenantId, async (tx) => {
      const supprimees = await tx
        .delete(droitsHa)
        .where(
          and(
            eq(droitsHa.tenantId, tenantId),
            eq(droitsHa.logementId, logementId),
            eq(droitsHa.profil, profil),
            eq(droitsHa.capacite, capacite),
            eq(droitsHa.cible, cible),
          ),
        )
        .returning({ id: droitsHa.id });
      return supprimees.length > 0;
    });
  }
}