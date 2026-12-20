import { and, asc, eq, isNull, or } from "drizzle-orm";
import type {
  CreerRegleGapNightData,
  CreerRegleLastMinuteData,
  CreerRemiseSejourData,
  CreerSaisonData,
  TarificationRepository,
} from "@/application/ports/tarification-repository";
import type {
  RegleGapNight,
  RegleLastMinute,
  RegleRemiseSejour,
  Saison,
} from "@/domain/tarification";
import { withTenant } from "../client";
import {
  gapNights,
  logements,
  reglesLastMinute,
  remisesSejour,
  saisons,
} from "../schema";

function versSaison(row: typeof saisons.$inferSelect): Saison {
  return {
    id: row.id,
    logementId: row.logementId,
    nom: row.nom,
    debut: row.debut,
    fin: row.fin,
    prixNuitCentimes: row.prixNuitCentimes,
    priorite: row.priorite,
  };
}

function versRegle(
  row: typeof reglesLastMinute.$inferSelect,
): RegleLastMinute {
  return {
    id: row.id,
    logementId: row.logementId,
    joursAvant: row.joursAvant,
    remiseBp: row.remiseBp,
    actif: row.actif,
  };
}

export class DrizzleTarificationRepository implements TarificationRepository {
  async listerSaisons(
    tenantId: string,
    logementId: string,
  ): Promise<Saison[]> {
    return withTenant(tenantId, async (tx) => {
      const rows = await tx
        .select()
        .from(saisons)
        .where(
          and(
            eq(saisons.tenantId, tenantId),
            or(
              eq(saisons.logementId, logementId),
              isNull(saisons.logementId),
            ),
          ),
        )
        .orderBy(asc(saisons.debut));
      return rows.map(versSaison);
    });
  }

  async creerSaison(data: CreerSaisonData): Promise<Saison> {
    return withTenant(data.tenantId, async (tx) => {
      const [row] = await tx
        .insert(saisons)
        .values({
          tenantId: data.tenantId,
          logementId: data.logementId,
          nom: data.nom,
          debut: data.debut,
          fin: data.fin,
          prixNuitCentimes: data.prixNuitCentimes,
          priorite: data.priorite,
        })
        .returning();
      return versSaison(row!);
    });
  }

  async supprimerSaison(
    tenantId: string,
    saisonId: string,
  ): Promise<boolean> {
    return withTenant(tenantId, async (tx) => {
      const supprimees = await tx
        .delete(saisons)
        .where(and(eq(saisons.tenantId, tenantId), eq(saisons.id, saisonId)))
        .returning({ id: saisons.id });
      return supprimees.length > 0;
    });
  }

  async listerReglesLastMinute(
    tenantId: string,
    logementId: string,
  ): Promise<RegleLastMinute[]> {
    return withTenant(tenantId, async (tx) => {
      const rows = await tx
        .select()
        .from(reglesLastMinute)
        .where(
          and(
            eq(reglesLastMinute.tenantId, tenantId),
            or(
              eq(reglesLastMinute.logementId, logementId),
              isNull(reglesLastMinute.logementId),
            ),
          ),
        )
        .orderBy(asc(reglesLastMinute.joursAvant));
      return rows.map(versRegle);
    });
  }

  async creerRegleLastMinute(
    data: CreerRegleLastMinuteData,
  ): Promise<RegleLastMinute> {
    return withTenant(data.tenantId, async (tx) => {
      const [row] = await tx
        .insert(reglesLastMinute)
        .values({
          tenantId: data.tenantId,
          logementId: data.logementId,
          joursAvant: data.joursAvant,
          remiseBp: data.remiseBp,
          actif: data.actif ?? true,
        })
        .returning();
      return versRegle(row!);
    });
  }

  async supprimerRegleLastMinute(
    tenantId: string,
    regleId: string,
  ): Promise<boolean> {
    return withTenant(tenantId, async (tx) => {
      const supprimees = await tx
        .delete(reglesLastMinute)
        .where(
          and(
            eq(reglesLastMinute.tenantId, tenantId),
            eq(reglesLastMinute.id, regleId),
          ),
        )
        .returning({ id: reglesLastMinute.id });
      return supprimees.length > 0;
    });
  }

  async listerReglesGap(
    tenantId: string,
    logementId: string,
  ): Promise<RegleGapNight[]> {
    return withTenant(tenantId, async (tx) => {
      const rows = await tx
        .select()
        .from(gapNights)
        .where(
          and(
            eq(gapNights.tenantId, tenantId),
            or(eq(gapNights.logementId, logementId), isNull(gapNights.logementId)),
          ),
        )
        .orderBy(asc(gapNights.nuitsMax));
      return rows.map((row) => ({
        id: row.id,
        logementId: row.logementId,
        nuitsMax: row.nuitsMax,
        remiseBp: row.remiseBp,
        actif: row.actif,
      }));
    });
  }

  async creerRegleGap(data: CreerRegleGapNightData): Promise<RegleGapNight> {
    return withTenant(data.tenantId, async (tx) => {
      const [row] = await tx
        .insert(gapNights)
        .values({
          tenantId: data.tenantId,
          logementId: data.logementId,
          nuitsMax: data.nuitsMax,
          remiseBp: data.remiseBp,
          actif: data.actif ?? true,
        })
        .returning();
      return {
        id: row!.id,
        logementId: row!.logementId,
        nuitsMax: row!.nuitsMax,
        remiseBp: row!.remiseBp,
        actif: row!.actif,
      };
    });
  }

  async supprimerRegleGap(
    tenantId: string,
    regleId: string,
  ): Promise<boolean> {
    return withTenant(tenantId, async (tx) => {
      const supprimees = await tx
        .delete(gapNights)
        .where(and(eq(gapNights.tenantId, tenantId), eq(gapNights.id, regleId)))
        .returning({ id: gapNights.id });
      return supprimees.length > 0;
    });
  }

  async listerRemisesSejour(
    tenantId: string,
    logementId: string,
  ): Promise<RegleRemiseSejour[]> {
    return withTenant(tenantId, async (tx) => {
      const rows = await tx
        .select()
        .from(remisesSejour)
        .where(
          and(
            eq(remisesSejour.tenantId, tenantId),
            or(
              eq(remisesSejour.logementId, logementId),
              isNull(remisesSejour.logementId),
            ),
          ),
        )
        .orderBy(asc(remisesSejour.nuitsMin));
      return rows.map((row) => ({
        id: row.id,
        logementId: row.logementId,
        nuitsMin: row.nuitsMin,
        remiseBp: row.remiseBp,
        actif: row.actif,
      }));
    });
  }

  async creerRemiseSejour(
    data: CreerRemiseSejourData,
  ): Promise<RegleRemiseSejour> {
    return withTenant(data.tenantId, async (tx) => {
      const [row] = await tx
        .insert(remisesSejour)
        .values({
          tenantId: data.tenantId,
          logementId: data.logementId,
          nuitsMin: data.nuitsMin,
          remiseBp: data.remiseBp,
          actif: data.actif ?? true,
        })
        .returning();
      return {
        id: row!.id,
        logementId: row!.logementId,
        nuitsMin: row!.nuitsMin,
        remiseBp: row!.remiseBp,
        actif: row!.actif,
      };
    });
  }

  async supprimerRemiseSejour(
    tenantId: string,
    regleId: string,
  ): Promise<boolean> {
    return withTenant(tenantId, async (tx) => {
      const supprimees = await tx
        .delete(remisesSejour)
        .where(
          and(eq(remisesSejour.tenantId, tenantId), eq(remisesSejour.id, regleId)),
        )
        .returning({ id: remisesSejour.id });
      return supprimees.length > 0;
    });
  }

  async lirePlancher(tenantId: string, logementId: string): Promise<number> {
    return withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .select({ plancher: logements.prixPlancherCentimes })
        .from(logements)
        .where(
          and(eq(logements.tenantId, tenantId), eq(logements.id, logementId)),
        )
        .limit(1);
      return row?.plancher ?? 0;
    });
  }

  async definirPlancher(
    tenantId: string,
    logementId: string,
    plancherCentimes: number,
  ): Promise<void> {
    await withTenant(tenantId, async (tx) => {
      await tx
        .update(logements)
        .set({ prixPlancherCentimes: plancherCentimes, updatedAt: new Date() })
        .where(
          and(eq(logements.tenantId, tenantId), eq(logements.id, logementId)),
        );
    });
  }
}
