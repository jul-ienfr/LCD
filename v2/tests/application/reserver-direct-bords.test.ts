import { describe, expect, it } from "vitest";
import type {
  CreerEcheancePaiementData,
  EcheancesPaiementRepository,
} from "@/application/ports/echeances-paiement-repository";
import type { ParametresFiscauxRepository } from "@/application/ports/parametres-fiscaux-repository";
import type { PromotionsRepository } from "@/application/ports/promotions-repository";
import type { DemanderReservationDirecte } from "@/application/use-cases/reservation-directe";
import { ReserverDirect } from "@/application/use-cases/reserver-direct";
import type { Reservation } from "@/domain/reservation";

const DEVIS = {
  nuits: 1,
  totalCentimes: 0,
  lignes: [],
};

const RESERVATION: Reservation = {
  id: "r1",
  tenantId: "t1",
  logementId: "l1",
  ref: "DIR-TEST123456",
  clientNom: "Camille Martin",
  clientEmail: "[EMAIL_9]",
  voyageurs: 2,
  debut: "2026-12-01",
  fin: "2026-12-02",
  statut: "brouillon",
  montantCentimes: 0,
  source: "direct",
  fluxIcsId: null,
  departConfirmeLe: null,
  departNote: null,
  createdAt: new Date("2026-11-06T10:00:00Z"),
  updatedAt: new Date("2026-11-06T10:00:00Z"),
};

function creerCas(promotion: unknown) {
  const demander = {
    preparer: async () => DEVIS,
    executer: async () => ({ reservation: RESERVATION, devis: DEVIS }),
  } as unknown as DemanderReservationDirecte;

  const fiscal = {
    trouver: async () => ({
      tenantId: "t1",
      tauxTvaBp: 1_000,
      taxeSejourNuitPersonneCentimes: 0,
      taxeSejourPlafondCentimes: null,
      prefixeFacture: "FAC",
      mentionsLegales: null,
    }),
  } as unknown as ParametresFiscauxRepository;

  const promotions = {
    trouverParCode: async () => promotion,
  } as unknown as PromotionsRepository;

  const echeances = {
    creerPlusieurs: async (entrees: CreerEcheancePaiementData[]) =>
      entrees.map((entree, index) => ({
        id: `e${index}`,
        ...entree,
        statut: entree.statut ?? "a_payer",
        paiementId: null,
      })),
  } as unknown as EcheancesPaiementRepository;

  return new ReserverDirect(demander, fiscal, promotions, echeances);
}

const BASE = {
  tenantId: "t1",
  logementId: "l1",
  ref: "DIR-TEST123456",
  clientNom: "Camille Martin",
  clientEmail: "[EMAIL_9]",
  voyageurs: 2,
  debut: "2026-12-01",
  fin: "2026-12-02",
  maintenant: new Date("2026-11-06T10:00:00Z"),
};

describe("ReserverDirect — bords", () => {
  it("refuse un code promotionnel inapplicable au séjour", async () => {
    // Promotion pour un autre logement : présente mais non applicable.
    const cas = creerCas({
      id: "p1",
      code: "AUTRE",
      type: "pourcentage",
      valeur: 10,
      conditions: { logementId: "autre-logement" },
      actif: true,
      debutAt: null,
      finAt: null,
    });

    await expect(
      cas.executer({ ...BASE, codePromo: "AUTRE" }),
    ).rejects.toThrow(/n'est pas applicable/);
  });

  it("refuse un total non strictement positif", async () => {
    // Sans taxe ni remise, le devis à 0 centime est refusé avant toute écriture.
    const cas = creerCas(null);
    await expect(cas.executer(BASE)).rejects.toThrow(
      /total de la réservation est invalide/,
    );
  });
});
