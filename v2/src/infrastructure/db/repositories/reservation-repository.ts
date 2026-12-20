import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  gte,
  ilike,
  inArray,
  lt,
  lte,
  ne,
  or,
  type SQL,
} from "drizzle-orm";
import type {
  CreerReservationData,
  FiltreReservations,
  OptionsListeReservations,
  ReservationRepository,
} from "@/application/ports/reservation-repository";
import type {
  EcheancePaiement,
  EcheanceSansReservation,
} from "@/application/ports/echeances-paiement-repository";
import type {
  MiseAJourReservationFournisseurData,
  ReservationFournisseurRepository,
} from "@/application/ports/reservation-fournisseur-repository";
import type { Reservation } from "@/domain/reservation";
import { withTenant } from "../client";
import { echeancesPaiement, logements, reservations } from "../schema";

function valeursReservation(data: CreerReservationData) {
  return {
    tenantId: data.tenantId,
    logementId: data.logementId,
    ref: data.ref,
    clientNom: data.clientNom,
    clientEmail: data.clientEmail,
    langue: data.langue ?? "fr",
    voyageurs: data.voyageurs,
    debut: data.debut,
    fin: data.fin,
    montantCentimes: data.montantCentimes,
    source: data.source ?? "direct",
    statut: data.statut ?? "brouillon",
  };
}

function versEcheance(
  row: typeof echeancesPaiement.$inferSelect,
): EcheancePaiement {
  return {
    id: row.id,
    tenantId: row.tenantId,
    reservationId: row.reservationId,
    type: row.type as EcheancePaiement["type"],
    montantCentimes: row.montantCentimes,
    exigibleLe: row.exigibleLe,
    statut: row.statut as EcheancePaiement["statut"],
    paiementId: row.paiementId,
  };
}

function versDomaine(row: typeof reservations.$inferSelect): Reservation {
  return {
    id: row.id,
    tenantId: row.tenantId,
    logementId: row.logementId,
    ref: row.ref,
    clientNom: row.clientNom,
    clientEmail: row.clientEmail,
    langue: row.langue,
    voyageurs: row.voyageurs,
    debut: row.debut,
    fin: row.fin,
    statut: row.statut as Reservation["statut"],
    montantCentimes: row.montantCentimes,
    commissionCanalCentimes: row.commissionCanalCentimes,
    fraisCanalCentimes: row.fraisCanalCentimes,
    source: row.source,
    fluxIcsId: row.fluxIcsId,
    departConfirmeLe: row.departConfirmeLe,
    departNote: row.departNote,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function conditionsFiltre(
  tenantId: string,
  filtre: FiltreReservations | undefined,
): SQL[] {
  const conditions: SQL[] = [eq(reservations.tenantId, tenantId)];
  if (!filtre) return conditions;
  if (filtre.logementId)
    conditions.push(eq(reservations.logementId, filtre.logementId));
  if (filtre.periode) {
    conditions.push(lt(reservations.debut, filtre.periode.fin));
    conditions.push(gt(reservations.fin, filtre.periode.debut));
  }
  if (filtre.finMin) conditions.push(gte(reservations.fin, filtre.finMin));
  if (filtre.debutMax)
    conditions.push(lte(reservations.debut, filtre.debutMax));
  if (filtre.statut) conditions.push(eq(reservations.statut, filtre.statut));
  if (filtre.recherche?.trim()) {
    const like = `%${filtre.recherche.trim()}%`;
    const clause = or(
      ilike(reservations.ref, like),
      ilike(reservations.clientNom, like),
      ilike(reservations.clientEmail, like),
    );
    if (clause) conditions.push(clause);
  }
  return conditions;
}

function conditionRecherche(terme: string): SQL | undefined {
  const q = terme.trim();
  if (!q) return undefined;
  const like = `%${q}%`;
  return or(
    ilike(reservations.ref, like),
    ilike(reservations.clientNom, like),
    ilike(reservations.clientEmail, like),
    ilike(logements.nom, like),
  );
}

function ordreReservation(
  ordre: OptionsListeReservations["ordre"],
): ReturnType<typeof asc> | ReturnType<typeof desc> {
  if (ordre === "debut-desc") return desc(reservations.debut);
  if (ordre === "fin-asc") return asc(reservations.fin);
  return asc(reservations.debut);
}

export class DrizzleReservationRepository
  implements ReservationRepository, ReservationFournisseurRepository
{
  async creer(data: CreerReservationData): Promise<Reservation> {
    return withTenant(data.tenantId, async (tx) => {
      const [row] = await tx
        .insert(reservations)
        .values(valeursReservation(data))
        .returning();

      if (!row) throw new Error("Réservation : aucune ligne retournée.");
      return versDomaine(row);
    });
  }

  /**
   * T042 : la réservation et ses échéances naissent dans la même transaction.
   * Un échec d'insertion d'échéance annule la réservation au lieu de laisser
   * un séjour sans échéancier.
   */
  async creerAvecEcheances(
    data: CreerReservationData,
    echeances: readonly EcheanceSansReservation[],
  ): Promise<{ reservation: Reservation; echeances: EcheancePaiement[] }> {
    return withTenant(data.tenantId, async (tx) => {
      const [row] = await tx
        .insert(reservations)
        .values(valeursReservation(data))
        .returning();
      if (!row) throw new Error("Réservation : aucune ligne retournée.");
      const reservation = versDomaine(row);

      if (echeances.length === 0) {
        return { reservation, echeances: [] };
      }
      const lignes = await tx
        .insert(echeancesPaiement)
        .values(
          echeances.map((echeance) => ({
            tenantId: data.tenantId,
            reservationId: reservation.id,
            type: echeance.type,
            montantCentimes: echeance.montantCentimes,
            exigibleLe: echeance.exigibleLe,
            statut: echeance.statut ?? "a_payer",
          })),
        )
        .returning();
      return { reservation, echeances: lignes.map(versEcheance) };
    });
  }

  async listerParMois(
    tenantId: string,
    debut: string,
    fin: string,
    zoneId?: string,
  ): Promise<Reservation[]> {
    return withTenant(tenantId, async (tx) => {
      const rows = await tx
        .select({ reservation: reservations })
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
            lt(reservations.debut, fin),
            gt(reservations.fin, debut),
          ),
        )
        .orderBy(asc(reservations.debut));
      return rows.map((row) => versDomaine(row.reservation));
    });
  }

  async listerPage(
    tenantId: string,
    options: OptionsListeReservations,
  ): Promise<Reservation[]> {
    const limite = Math.max(1, Math.min(200, Math.trunc(options.limite)));
    const decalage = Math.max(0, Math.trunc(options.decalage));
    const recherche = options.recherche?.trim();
    return withTenant(tenantId, async (tx) => {
      const conditions = conditionsFiltre(tenantId, options);
      if (recherche) {
        const clause = conditionRecherche(recherche);
        if (clause) conditions.push(clause);
        const rows = await tx
          .select({ reservation: reservations })
          .from(reservations)
          .innerJoin(logements, eq(logements.id, reservations.logementId))
          .where(and(...conditions))
          .orderBy(ordreReservation(options.ordre))
          .limit(limite)
          .offset(decalage);
        return rows.map((row) => versDomaine(row.reservation));
      }
      const rows = await tx
        .select()
        .from(reservations)
        .where(and(...conditions))
        .orderBy(ordreReservation(options.ordre))
        .limit(limite)
        .offset(decalage);
      return rows.map(versDomaine);
    });
  }

  async compter(
    tenantId: string,
    filtre: FiltreReservations = {},
  ): Promise<number> {
    const recherche = filtre.recherche?.trim();
    return withTenant(tenantId, async (tx) => {
      const conditions = conditionsFiltre(tenantId, filtre);
      if (recherche) {
        const clause = conditionRecherche(recherche);
        if (clause) conditions.push(clause);
        const [row] = await tx
          .select({ nombre: count() })
          .from(reservations)
          .innerJoin(logements, eq(logements.id, reservations.logementId))
          .where(and(...conditions));
        return Number(row?.nombre ?? 0);
      }
      const [row] = await tx
        .select({ nombre: count() })
        .from(reservations)
        .where(and(...conditions));
      return Number(row?.nombre ?? 0);
    });
  }

  async rechercher(
    tenantId: string,
    terme: string,
    limite: number,
  ): Promise<Reservation[]> {
    const borne = Math.max(1, Math.min(50, Math.trunc(limite)));
    return withTenant(tenantId, async (tx) => {
      const recherche = conditionRecherche(terme);
      if (!recherche) return [];
      const rows = await tx
        .select({ reservation: reservations })
        .from(reservations)
        .innerJoin(logements, eq(logements.id, reservations.logementId))
        .where(and(eq(reservations.tenantId, tenantId), recherche))
        .orderBy(asc(reservations.debut))
        .limit(borne);
      return rows.map((row) => versDomaine(row.reservation));
    });
  }

  async listerParIds(
    tenantId: string,
    ids: readonly string[],
  ): Promise<Reservation[]> {
    if (ids.length === 0) return [];
    return withTenant(tenantId, async (tx) => {
      const rows = await tx
        .select()
        .from(reservations)
        .where(
          and(
            eq(reservations.tenantId, tenantId),
            inArray(reservations.id, [...ids]),
          ),
        );
      return rows.map(versDomaine);
    });
  }

  async chevauche(
    tenantId: string,
    logementId: string,
    debut: string,
    fin: string,
  ): Promise<boolean> {
    return withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .select({ id: reservations.id })
        .from(reservations)
        .where(
          and(
            eq(reservations.tenantId, tenantId),
            eq(reservations.logementId, logementId),
            lt(reservations.debut, fin),
            gt(reservations.fin, debut),
          ),
        )
        .limit(1);
      return Boolean(row);
    });
  }

  async trouverParId(
    tenantId: string,
    id: string,
  ): Promise<Reservation | null> {
    return withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .select()
        .from(reservations)
        .where(
          and(
            eq(reservations.tenantId, tenantId),
            eq(reservations.id, id),
          ),
        )
        .limit(1);
      return row ? versDomaine(row) : null;
    });
  }

  async listerTous(tenantId: string): Promise<Reservation[]> {
    return withTenant(tenantId, async (tx) => {
      const rows = await tx
        .select()
        .from(reservations)
        .where(eq(reservations.tenantId, tenantId))
        .orderBy(asc(reservations.debut));
      return rows.map(versDomaine);
    });
  }

  /** Réservations créées sur la période, quel que soit le séjour. */
  async listerCreeesPeriode(
    tenantId: string,
    debut: string,
    finExclue: string,
    zoneId?: string,
  ): Promise<Reservation[]> {
    return withTenant(tenantId, async (tx) => {
      const rows = await tx
        .select({ reservation: reservations })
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
            gte(reservations.createdAt, new Date(`${debut}T00:00:00.000Z`)),
            lt(reservations.createdAt, new Date(`${finExclue}T00:00:00.000Z`)),
          ),
        )
        .orderBy(asc(reservations.createdAt));
      return rows.map((row) => versDomaine(row.reservation));
    });
  }

  async trouverParRef(
    tenantId: string,
    ref: string,
  ): Promise<Reservation | null> {
    return withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .select()
        .from(reservations)
        .where(
          and(eq(reservations.tenantId, tenantId), eq(reservations.ref, ref)),
        )
        .limit(1);
      return row ? versDomaine(row) : null;
    });
  }

  async trouverParReference(
    tenantId: string,
    logementId: string,
    reference: string,
  ): Promise<Reservation | null> {
    return withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .select()
        .from(reservations)
        .where(
          and(
            eq(reservations.tenantId, tenantId),
            eq(reservations.logementId, logementId),
            eq(reservations.ref, reference),
          ),
        )
        .limit(1);
      return row ? versDomaine(row) : null;
    });
  }

  async listerChevauchements(
    tenantId: string,
    logementId: string,
    debut: string,
    fin: string,
  ): Promise<Reservation[]> {
    return withTenant(tenantId, async (tx) => {
      const rows = await tx
        .select()
        .from(reservations)
        .where(
          and(
            eq(reservations.tenantId, tenantId),
            eq(reservations.logementId, logementId),
            ne(reservations.statut, "annulee"),
            lt(reservations.debut, fin),
            gt(reservations.fin, debut),
          ),
        );
      return rows.map(versDomaine);
    });
  }

  async mettreAJour(
    tenantId: string,
    id: string,
    data: MiseAJourReservationFournisseurData,
  ): Promise<Reservation> {
    return withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .update(reservations)
        .set({
          debut: data.debut,
          fin: data.fin,
          clientNom: data.clientNom,
          clientEmail: data.clientEmail,
          montantCentimes: data.montantCentimes,
          statut: data.statut,
          updatedAt: new Date(),
        })
        .where(
          and(eq(reservations.tenantId, tenantId), eq(reservations.id, id)),
        )
        .returning();
      if (!row) throw new Error("Réservation fournisseur introuvable.");
      return versDomaine(row);
    });
  }

  /**
   * Renseigne la commission et les frais du canal sur une réservation,
   * repérée par sa référence staff. Retourne `false` si elle n'existe pas.
   */
  async mettreAJourCommissionCanal(
    tenantId: string,
    ref: string,
    commissionCanalCentimes: number,
    fraisCanalCentimes: number,
  ): Promise<boolean> {
    return withTenant(tenantId, async (tx) => {
      const rows = await tx
        .update(reservations)
        .set({
          commissionCanalCentimes,
          fraisCanalCentimes,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(reservations.tenantId, tenantId),
            eq(reservations.ref, ref),
          ),
        )
        .returning({ id: reservations.id });
      return rows.length > 0;
    });
  }

  async confirmerDepart(
    tenantId: string,
    id: string,
    note: string | null,
  ): Promise<Reservation | null> {
    return withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .update(reservations)
        .set({
          departConfirmeLe: new Date(),
          departNote: note,
          updatedAt: new Date(),
        })
        .where(
          and(eq(reservations.tenantId, tenantId), eq(reservations.id, id)),
        )
        .returning();
      return row ? versDomaine(row) : null;
    });
  }

  async deplacer(
    tenantId: string,
    id: string,
    debut: string,
    fin: string,
  ): Promise<Reservation | null> {
    return withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .update(reservations)
        .set({ debut, fin, updatedAt: new Date() })
        .where(
          and(eq(reservations.tenantId, tenantId), eq(reservations.id, id)),
        )
        .returning();
      return row ? versDomaine(row) : null;
    });
  }

  async annuler(tenantId: string, id: string): Promise<Reservation | null> {
    return withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .update(reservations)
        .set({ statut: "annulee", updatedAt: new Date() })
        .where(
          and(eq(reservations.tenantId, tenantId), eq(reservations.id, id)),
        )
        .returning();
      return row ? versDomaine(row) : null;
    });
  }
}
