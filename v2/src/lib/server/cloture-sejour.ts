/**
 * Clôture d'un séjour — lecture et écriture (spec 008, T020).
 *
 * Une réservation `terminee` ne dit pas QUAND quelqu'un est parti. La clôture
 * porte l'instant réel, et c'est lui qui raccourcit la fenêtre d'accès.
 *
 * Une seule ligne par réservation (index unique) : une clôture se corrige, elle
 * ne se duplique pas.
 */

import { and, eq } from "drizzle-orm";

import { withTenant } from "@/infrastructure/db/client";
import { cloturesSejour } from "@/infrastructure/db/schema";
import type { CloturePourFenetre } from "@/domain/ha/fenetre";

export interface ClotureSejour {
  id: string;
  reservationId: string;
  finReelle: string;
  acteur: string;
  motif: string;
}

function versCloture(row: typeof cloturesSejour.$inferSelect): ClotureSejour {
  return {
    id: row.id,
    reservationId: row.reservationId,
    finReelle: row.finReelle.toISOString(),
    acteur: row.acteur,
    motif: row.motif,
  };
}

/** La clôture d'une réservation, si elle existe. */
export async function clotureDeSejour(
  tenantId: string,
  reservationId: string,
): Promise<CloturePourFenetre | null> {
  return withTenant(tenantId, async (tx) => {
    const [row] = await tx
      .select()
      .from(cloturesSejour)
      .where(
        and(
          eq(cloturesSejour.tenantId, tenantId),
          eq(cloturesSejour.reservationId, reservationId),
        ),
      )
      .limit(1);
    return row ? { finReelle: row.finReelle.toISOString() } : null;
  });
}

export async function lireCloture(
  tenantId: string,
  reservationId: string,
): Promise<ClotureSejour | null> {
  return withTenant(tenantId, async (tx) => {
    const [row] = await tx
      .select()
      .from(cloturesSejour)
      .where(
        and(
          eq(cloturesSejour.tenantId, tenantId),
          eq(cloturesSejour.reservationId, reservationId),
        ),
      )
      .limit(1);
    return row ? versCloture(row) : null;
  });
}

/**
 * Enregistre ou corrige la clôture d'un séjour.
 *
 * `onConflictDoUpdate` sur `reservation_id` : un second appel corrige l'instant
 * au lieu d'échouer. Un départ signalé deux fois (voyageur puis gestionnaire)
 * doit garder le dernier fait constaté, pas provoquer une erreur opaque.
 */
export async function enregistrerCloture(input: {
  tenantId: string;
  reservationId: string;
  finReelle: Date;
  acteur: string;
  motif: "voyageur" | "gestionnaire" | "proprietaire" | "admin" | "fin_naturelle";
}): Promise<ClotureSejour> {
  return withTenant(input.tenantId, async (tx) => {
    const [row] = await tx
      .insert(cloturesSejour)
      .values({
        tenantId: input.tenantId,
        reservationId: input.reservationId,
        finReelle: input.finReelle,
        acteur: input.acteur,
        motif: input.motif,
      })
      .onConflictDoUpdate({
        target: cloturesSejour.reservationId,
        set: {
          finReelle: input.finReelle,
          acteur: input.acteur,
          motif: input.motif,
        },
      })
      .returning();
    if (!row) {
      throw new Error("Clôture non enregistrée : aucune ligne retournée.");
    }
    return versCloture(row);
  });
}
