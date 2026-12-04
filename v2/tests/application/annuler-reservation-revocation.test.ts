/**
 * Tests de révocation à l'annulation (spec 008, FR-009 — T003).
 *
 * Faille constatée : annuler une réservation ne touchait aucun accès serrure.
 * Un séjour annulé gardait son code actif jusqu'à sa fin prévue.
 */

import { describe, expect, it, vi } from "vitest";

import { AnnulerReservation } from "@/application/use-cases/annuler-reservation";
import type {
  AccesSerrureRepository,
  AccesSerrureRow,
} from "@/application/ports/guides-repository";
import type { ReservationRepository } from "@/application/ports/reservation-repository";
import type { EcheancesPaiementRepository } from "@/application/ports/echeances-paiement-repository";
import type { PaiementRepository } from "@/application/ports/paiement-repository";
import type { PolitiqueAnnulation } from "@/domain/echeancier";

const TENANT = "t1";

/** Politique réelle : au moins un palier, sinon le domaine refuse. */
const POLITIQUE: PolitiqueAnnulation = {
  paliers: [{ joursAvantMin: 0, pourcentageRembourse: 0 }],
};
const RESA = "r1";

const reservation = {
  id: RESA,
  tenantId: TENANT,
  logementId: "l1",
  ref: "RESA-1",
  clientNom: null,
  clientEmail: null,
  voyageurs: 2,
  debut: "2026-12-10",
  fin: "2026-12-17",
  statut: "confirmee" as const,
  montantCentimes: 90000,
  source: "manuel",
  fluxIcsId: null,
};

function fabriqueAcces(id: string, statut: AccesSerrureRow["statut"]): AccesSerrureRow {
  return { id, statut } as AccesSerrureRow;
}

function dependances(depotAcces: AccesSerrureRepository) {
  const reservations = {
    trouverParId: vi.fn().mockResolvedValue(reservation),
    annuler: vi.fn().mockResolvedValue({ ...reservation, statut: "annulee" }),
  } as unknown as ReservationRepository;

  const echeances = {
    annulerRestantes: vi.fn().mockResolvedValue(0),
  } as unknown as EcheancesPaiementRepository;

  const paiements = {
    listerParReservation: vi.fn().mockResolvedValue([]),
  } as unknown as PaiementRepository;

  return { reservations, echeances, paiements, acces: depotAcces };
}

describe("AnnulerReservation — révocation des accès", () => {
  it("révoque tous les accès actifs de la réservation", async () => {
    const acces = {
      listerParReservation: vi
        .fn()
        .mockResolvedValue([fabriqueAcces("a1", "actif"), fabriqueAcces("a2", "actif")]),
      revoquer: vi.fn().mockResolvedValue(fabriqueAcces("a1", "revoque")),
    } as unknown as AccesSerrureRepository;

    const deps = dependances(acces);
    const resultat = await new AnnulerReservation(
      deps.reservations,
      deps.echeances,
      deps.paiements,
      undefined,
      undefined,
      acces,
    ).executer({ tenantId: TENANT, reservationId: RESA, politique: POLITIQUE });

    expect(resultat.accesRevoques).toBe(2);
    expect(acces.revoquer).toHaveBeenCalledTimes(2);
    expect(acces.revoquer).toHaveBeenCalledWith(
      TENANT,
      "a1",
      expect.objectContaining({ par: "annulation" }),
    );
  });

  it("trace le motif fourni comme auteur de la révocation", async () => {
    const acces = {
      listerParReservation: vi.fn().mockResolvedValue([fabriqueAcces("a1", "actif")]),
      revoquer: vi.fn().mockResolvedValue(fabriqueAcces("a1", "revoque")),
    } as unknown as AccesSerrureRepository;

    const deps = dependances(acces);
    await new AnnulerReservation(
      deps.reservations,
      deps.echeances,
      deps.paiements,
      undefined,
      undefined,
      acces,
    ).executer({
      tenantId: TENANT,
      reservationId: RESA,
      politique: POLITIQUE,
      motif: "demande voyageur",
    });

    expect(acces.revoquer).toHaveBeenCalledWith(
      TENANT,
      "a1",
      expect.objectContaining({ par: "demande voyageur" }),
    );
  });

  it("ne compte pas un accès que la révocation ne retrouve pas", async () => {
    const acces = {
      listerParReservation: vi.fn().mockResolvedValue([fabriqueAcces("a1", "actif")]),
      revoquer: vi.fn().mockResolvedValue(null),
    } as unknown as AccesSerrureRepository;

    const deps = dependances(acces);
    const resultat = await new AnnulerReservation(
      deps.reservations,
      deps.echeances,
      deps.paiements,
      undefined,
      undefined,
      acces,
    ).executer({ tenantId: TENANT, reservationId: RESA, politique: POLITIQUE });

    expect(resultat.accesRevoques).toBe(0);
  });

  it("ne révoque pas un accès déjà révoqué ou expiré", async () => {
    const acces = {
      listerParReservation: vi
        .fn()
        .mockResolvedValue([fabriqueAcces("a1", "revoque"), fabriqueAcces("a2", "expire")]),
      revoquer: vi.fn(),
    } as unknown as AccesSerrureRepository;

    const deps = dependances(acces);
    const resultat = await new AnnulerReservation(
      deps.reservations,
      deps.echeances,
      deps.paiements,
      undefined,
      undefined,
      acces,
    ).executer({ tenantId: TENANT, reservationId: RESA, politique: POLITIQUE });

    expect(resultat.accesRevoques).toBe(0);
    expect(acces.revoquer).not.toHaveBeenCalled();
  });

  it("fonctionne sans dépôt d'accès (compatibilité de construction)", async () => {
    const deps = dependances({} as AccesSerrureRepository);
    const resultat = await new AnnulerReservation(
      deps.reservations,
      deps.echeances,
      deps.paiements,
    ).executer({ tenantId: TENANT, reservationId: RESA, politique: POLITIQUE });

    expect(resultat.accesRevoques).toBe(0);
    expect(resultat.dejaAnnulee).toBe(false);
  });

  it("sur une réservation déjà annulée, ne révoque rien et le dit", async () => {
    const acces = {
      listerParReservation: vi.fn(),
      revoquer: vi.fn(),
    } as unknown as AccesSerrureRepository;

    const deps = dependances(acces);
    (
      deps.reservations.trouverParId as ReturnType<typeof vi.fn>
    ).mockResolvedValue({ ...reservation, statut: "annulee" });

    const resultat = await new AnnulerReservation(
      deps.reservations,
      deps.echeances,
      deps.paiements,
      undefined,
      undefined,
      acces,
    ).executer({ tenantId: TENANT, reservationId: RESA, politique: POLITIQUE });

    expect(resultat.dejaAnnulee).toBe(true);
    expect(resultat.accesRevoques).toBe(0);
    expect(acces.revoquer).not.toHaveBeenCalled();
  });
});
