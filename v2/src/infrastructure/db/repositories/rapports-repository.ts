/**
 * T504 — Implémentation Drizzle du port `RapportsRepository`.
 *
 * Isolation tenant : toutes les lectures passent par `withTenant()` qui
 * positionne `app.tenant_id` ; les policies RLS filtrent en défense profonde.
 * Les requêtes restent de simples projections : aucun calcul métier n'est
 * fait ici (il vit dans `src/domain/releve-proprietaire.ts`).
 */
import { and, eq, gt, gte, inArray, lt, lte } from "drizzle-orm";
import type {
  DepensePeriodeRapport,
  LogementAvecMandat,
  RapportsRepository,
  ReservationPeriodeRapport,
  UpsellPeriodeRapport,
} from "@/application/ports/rapports-repository";
import { withTenant } from "../client";
import {
  commandesExtras,
  depenses,
  logementProprietaires,
  logements,
  reservations,
  users,
} from "../schema";

export class DrizzleRapportsRepository implements RapportsRepository {
  async listerReservationsPeriode(
    tenantId: string,
    premierJour: string,
    dernierJourExclu: string,
    zoneId?: string,
  ): Promise<ReservationPeriodeRapport[]> {
    return withTenant(tenantId, async (tx) => {
      const rows = await tx
        .select({
          id: reservations.id,
          logementId: reservations.logementId,
          debut: reservations.debut,
          fin: reservations.fin,
          statut: reservations.statut,
          montantCentimes: reservations.montantCentimes,
          voyageurs: reservations.voyageurs,
          commissionCanalCentimes: reservations.commissionCanalCentimes,
          fraisCanalCentimes: reservations.fraisCanalCentimes,
          source: reservations.source,
          createdAt: reservations.createdAt,
          departConfirmeLe: reservations.departConfirmeLe,
          clientEmail: reservations.clientEmail,
        })
        .from(reservations)
        .innerJoin(
          logements,
          and(
            eq(logements.id, reservations.logementId),
            eq(logements.tenantId, tenantId),
            zoneId ? eq(logements.zoneId, zoneId) : undefined,
          ),
        )
        .where(
          and(
            eq(reservations.tenantId, tenantId),
            lt(reservations.debut, dernierJourExclu),
            gt(reservations.fin, premierJour),
          ),
        );
      return rows.map((row) => ({
        id: row.id,
        logementId: row.logementId,
        debut: row.debut,
        fin: row.fin,
        statut: row.statut,
        montantCentimes: row.montantCentimes,
        voyageurs: row.voyageurs,
        commissionCanalCentimes: row.commissionCanalCentimes,
        fraisCanalCentimes: row.fraisCanalCentimes,
        source: row.source,
        createdAt: row.createdAt,
        departConfirmeLe: row.departConfirmeLe,
        clientEmail: row.clientEmail,
      }));
    });
  }

  async listerLogementsAvecMandat(
    tenantId: string,
    zoneId?: string,
  ): Promise<LogementAvecMandat[]> {
    return withTenant(tenantId, async (tx) => {
      const rows = await tx
        .select({
          logementId: logements.id,
          logementNom: logements.nom,
          proprietaireId: users.id,
          proprietaireNom: users.name,
          proprietaireEmail: users.email,
          proprietaireLangue: users.langue,
          commissionBp: logementProprietaires.commissionBp,
          chargesMensuellesCentimes:
            logementProprietaires.chargesMensuellesCentimes,
        })
        .from(logementProprietaires)
        .innerJoin(
          logements,
          and(
            eq(logements.id, logementProprietaires.logementId),
            eq(logements.tenantId, tenantId),
          ),
        )
        .innerJoin(
          users,
          and(
            eq(users.id, logementProprietaires.userId),
            eq(users.tenantId, tenantId),
          ),
        )
        .where(
          and(
            eq(logementProprietaires.tenantId, tenantId),
            eq(logementProprietaires.statut, "actif"),
            zoneId ? eq(logements.zoneId, zoneId) : undefined,
          ),
        );
      return rows.map((row) => ({
        logementId: row.logementId,
        logementNom: row.logementNom,
        proprietaireId: row.proprietaireId,
        proprietaireNom: row.proprietaireNom,
        proprietaireEmail: row.proprietaireEmail,
        proprietaireLangue: row.proprietaireLangue,
        commissionBp: row.commissionBp,
        chargesMensuellesCentimes: row.chargesMensuellesCentimes,
      }));
    });
  }

  /** FR-048 : dépenses datées dans la période, pour le relevé propriétaire. */
  async listerDepensesPeriode(
    tenantId: string,
    premierJour: string,
    dernierJour: string,
  ): Promise<DepensePeriodeRapport[]> {
    return withTenant(tenantId, async (tx) => {
      const rows = await tx
        .select({
          logementId: depenses.logementId,
          proprietaireId: depenses.proprietaireId,
          imputation: depenses.imputation,
          montantCentimes: depenses.montantCentimes,
          dateDepense: depenses.dateDepense,
        })
        .from(depenses)
        .where(
          and(
            eq(depenses.tenantId, tenantId),
            gte(depenses.dateDepense, premierJour),
            lte(depenses.dateDepense, dernierJour),
          ),
        );
      return rows.map((row) => ({
        logementId: row.logementId,
        proprietaireId: row.proprietaireId,
        imputation: row.imputation,
        montantCentimes: row.montantCentimes,
        dateDepense: row.dateDepense,
      }));
    });
  }

  /** FR-058 : upsells confirmés ou livrés, pour le rendement par séjour. */
  async listerUpsellsParReservation(
    tenantId: string,
    reservationIds: readonly string[],
  ): Promise<UpsellPeriodeRapport[]> {
    if (reservationIds.length === 0) return [];
    return withTenant(tenantId, async (tx) => {
      const rows = await tx
        .select({
          reservationId: commandesExtras.reservationId,
          montantCentimes: commandesExtras.totalCentimes,
        })
        .from(commandesExtras)
        .where(
          and(
            eq(commandesExtras.tenantId, tenantId),
            inArray(commandesExtras.reservationId, [...reservationIds]),
            inArray(commandesExtras.statut, ["confirmee", "livree"]),
          ),
        );
      return rows;
    });
  }
}
