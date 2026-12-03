import { describe, expect, it, vi } from "vitest";
import type { PolitiqueAnnulation } from "@/domain/echeancier";
import type { Paiement } from "@/application/ports/paiement";
import type { Reservation } from "@/domain/reservation";
import { AnnulerReservation } from "@/application/use-cases/annuler-reservation";
import { CautionRepositoryMemoire } from "../helpers/caution-repository-memoire";
import { EcheancesPaiementRepositoryMemoire } from "../helpers/echeances-paiement-repository-memoire";
import { PaiementRepositoryMemoire } from "../helpers/paiement-repository-memoire";
import { ReservationRepositoryMemoire } from "../helpers/reservation-repository-memoire";

const tenantId = "t-annul0001";
const logementId = "l-annul0002";

const POLITIQUE: PolitiqueAnnulation = {
  paliers: [
    { joursAvantMin: 30, pourcentageRembourse: 100 },
    { joursAvantMin: 7, pourcentageRembourse: 50 },
    { joursAvantMin: 0, pourcentageRembourse: 0 },
  ],
};

async function preparer(options: { debut?: string } = {}) {
  const reservations = new ReservationRepositoryMemoire();
  const reservation = await reservations.creer({
    tenantId,
    logementId,
    ref: "DIR-ANNUL-0001",
    clientNom: "Camille",
    clientEmail: "[EMAIL_4]",
    voyageurs: 2,
    debut: options.debut ?? "2027-01-10",
    fin: "2027-01-17",
    statut: "confirmee",
    montantCentimes: 120_000,
  });
  const echeances = new EcheancesPaiementRepositoryMemoire();
  await echeances.creerPlusieurs([
    {
      tenantId,
      reservationId: reservation.id,
      type: "acompte",
      montantCentimes: 36_000,
      exigibleLe: "2026-12-01",
    },
  ]);
  const paiements = new PaiementRepositoryMemoire();
  const cautions = new CautionRepositoryMemoire();
  const rembourser = vi.fn().mockResolvedValue({
    id: "re_1",
    montantCentimes: 1,
    statut: "rembourse",
  });
  const paiement = { rembourser } as unknown as Paiement;
  return { reservations, reservation, echeances, paiements, cautions, rembourser, paiement };
}

describe("AnnulerReservation — remboursements et cautions", () => {
  it("rembourse les cartes remboursables et ignore les autres moyens", async () => {
    const { reservations, reservation, echeances, paiements, rembourser, paiement } =
      await preparer();
    await paiements.creer({
      tenantId,
      reservationId: reservation.id,
      externalId: null,
      ref: "PAY-SANS-INTENT",
      montantCentimes: 1_000,
      mode: "cb",
      datePaiement: "2026-12-01",
    });
    await paiements.creer({
      tenantId,
      reservationId: reservation.id,
      externalId: "cs_session_checkout",
      ref: "PAY-SESSION",
      montantCentimes: 1_000,
      mode: "cb",
      datePaiement: "2026-12-01",
    });
    await paiements.creer({
      tenantId,
      reservationId: reservation.id,
      externalId: "pi_virement",
      ref: "PAY-VIREMENT",
      montantCentimes: 1_000,
      mode: "virement",
      datePaiement: "2026-12-01",
    });
    await paiements.creer({
      tenantId,
      reservationId: reservation.id,
      externalId: "pi_carte_1",
      ref: "PAY-CARTE-1",
      montantCentimes: 20_000,
      mode: "cb",
      datePaiement: "2026-12-01",
    });
    await paiements.creer({
      tenantId,
      reservationId: reservation.id,
      externalId: "pi_carte_2",
      ref: "PAY-CARTE-2",
      montantCentimes: 20_000,
      mode: "cb",
      datePaiement: "2026-12-01",
    });

    const cas = new AnnulerReservation(
      reservations,
      echeances,
      paiements,
      paiement,
    );
    const resultat = await cas.executer({
      tenantId,
      reservationId: reservation.id,
      politique: POLITIQUE,
      dateAnnulation: "2026-12-01",
    });

    // 43 000 payés, remboursés sur les deux cartes (20 000 + 20 000) ;
    // les 3 000 restants relèvent des moyens hors carte traités à la main.
    expect(resultat.montantPayeCentimes).toBe(43_000);
    expect(resultat.montantRembourseCentimes).toBe(43_000);
    expect(rembourser).toHaveBeenCalledTimes(2);
    expect(rembourser).toHaveBeenNthCalledWith(1, "pi_carte_1", 20_000);
    expect(rembourser).toHaveBeenNthCalledWith(2, "pi_carte_2", 20_000);
  });

  it("s'arrête dès que l'objectif de remboursement est atteint", async () => {
    const { reservations, reservation, echeances, paiements, rembourser, paiement } =
      await preparer();
    for (const [index, montant] of [15_000, 15_000, 15_000, 15_000].entries()) {
      await paiements.creer({
        tenantId,
        reservationId: reservation.id,
        externalId: `pi_carte_${index}`,
        ref: `PAY-CARTE-${index}`,
        montantCentimes: montant,
        mode: "cb",
        datePaiement: "2026-12-01",
      });
    }

    const resultat = await new AnnulerReservation(
      reservations,
      echeances,
      paiements,
      paiement,
    ).executer({
      tenantId,
      reservationId: reservation.id,
      politique: { paliers: [{ joursAvantMin: 0, pourcentageRembourse: 100 }], fraisFixeCentimes: 15_000 },
      dateAnnulation: "2026-12-01",
    });

    expect(resultat.montantPayeCentimes).toBe(60_000);
    expect(resultat.montantRembourseCentimes).toBe(45_000);
    expect(rembourser).toHaveBeenCalledTimes(3);
  });

  it("n'appelle pas le remboursement pour un palier à 0 %", async () => {
    const { reservations, reservation, echeances, paiements, rembourser, paiement } =
      await preparer();
    await paiements.creer({
      tenantId,
      reservationId: reservation.id,
      externalId: "pi_carte_1",
      ref: "PAY-CARTE-1",
      montantCentimes: 20_000,
      mode: "cb",
      datePaiement: "2026-12-01",
    });

    const resultat = await new AnnulerReservation(
      reservations,
      echeances,
      paiements,
      paiement,
    ).executer({
      tenantId,
      reservationId: reservation.id,
      politique: POLITIQUE,
      dateAnnulation: "2027-01-05",
    });

    expect(resultat.montantRembourseCentimes).toBe(0);
    expect(rembourser).not.toHaveBeenCalled();
  });

  it("libère une caution reçue et ignore les autres statuts", async () => {
    const { reservations, reservation, echeances, paiements, cautions } =
      await preparer();
    const caution = await cautions.creer({
      tenantId,
      reservationId: reservation.id,
      montantCentimes: 50_000,
    });
    await cautions.changerStatut(tenantId, caution.caution.id, {
      statut: "recue",
      dateReception: "2026-12-01",
    });

    const resultat = await new AnnulerReservation(
      reservations,
      echeances,
      paiements,
      undefined,
      cautions,
    ).executer({
      tenantId,
      reservationId: reservation.id,
      politique: POLITIQUE,
      dateAnnulation: "2026-12-01",
    });

    expect(resultat.cautionsLiberees).toBe(1);
    const apres = await cautions.trouverParReservation(tenantId, reservation.id);
    expect(apres?.statut).toBe("restituee");
    expect(apres?.dateRestitution).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(apres?.montantRetenuCentimes).toBe(0);
  });

  it("ne libère pas une caution non reçue ni absente", async () => {
    const premier = await preparer();
    const caution = await premier.cautions.creer({
      tenantId,
      reservationId: premier.reservation.id,
      montantCentimes: 50_000,
    });
    await premier.cautions.changerStatut(tenantId, caution.caution.id, {
      statut: "restituee",
    });
    const sansRestitution = await new AnnulerReservation(
      premier.reservations,
      premier.echeances,
      premier.paiements,
      undefined,
      premier.cautions,
    ).executer({
      tenantId,
      reservationId: premier.reservation.id,
      politique: POLITIQUE,
      dateAnnulation: "2026-12-01",
    });
    expect(sansRestitution.cautionsLiberees).toBe(0);

    const second = await preparer();
    const absente = await new AnnulerReservation(
      second.reservations,
      second.echeances,
      second.paiements,
      undefined,
      second.cautions,
    ).executer({
      tenantId,
      reservationId: second.reservation.id,
      politique: POLITIQUE,
    });
    expect(absente.cautionsLiberees).toBe(0);
  });

  it("utilise la date du jour quand aucune date n'est fournie", async () => {
    const { reservations, reservation, echeances, paiements } = await preparer({
      debut: "2099-01-10",
    });
    const resultat = await new AnnulerReservation(
      reservations,
      echeances,
      paiements,
    ).executer({
      tenantId,
      reservationId: reservation.id,
      politique: POLITIQUE,
    });
    expect(resultat.montantRembourseCentimes).toBe(0);
    expect(resultat.reservation.statut).toBe("annulee");
  });

  it("garde la réservation en mémoire si le dépôt n'a rien annulé", async () => {
    const { reservations, reservation, echeances, paiements } = await preparer();
    const reservationsSansAnnulation = Object.assign(
      Object.create(Object.getPrototypeOf(reservations)) as typeof reservations,
      {
        trouverParId: (t: string, id: string) => reservations.trouverParId(t, id),
        annuler: async (): Promise<Reservation | null> => null,
      },
    );

    const resultat = await new AnnulerReservation(
      reservationsSansAnnulation,
      echeances,
      paiements,
    ).executer({
      tenantId,
      reservationId: reservation.id,
      politique: POLITIQUE,
      dateAnnulation: "2026-12-01",
    });

    expect(resultat.reservation.id).toBe(reservation.id);
    expect(resultat.dejaAnnulee).toBe(false);
  });
});