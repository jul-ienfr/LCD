/**
 * Déplacement d'un séjour : accès ET messages (spec 008, T025).
 *
 * Les messages datés ne sont pas des lignes pré-planifiées : le planificateur
 * recalcule chaque jour la date de déclenchement depuis la réservation. Ce
 * test prouve donc que, après déplacement, l'ancienne date ne déclenche plus
 * rien et la nouvelle oui — en même temps que les accès serrure sont révoqués.
 */

import { describe, expect, it, vi } from "vitest";

import { DeplacerReservation } from "@/application/use-cases/deplacer-reservation";
import type { AccesSerrureRepository } from "@/application/ports/guides-repository";
import type { Automatisation } from "@/domain/automatisation-message";
import { declenchementsDu } from "@/lib/server/planificateur-messages";
import { BlocageRepositoryMemoire } from "../helpers/blocage-repository-memoire";
import { ReservationRepositoryMemoire } from "../helpers/reservation-repository-memoire";

const TENANT = "tenant-1";
const LOGEMENT = "log-1";

function automatisationJ7(): Automatisation {
  return {
    id: "auto-j7",
    tenantId: TENANT,
    code: "j7",
    libelle: "J-7",
    declencheur: "j-7",
    canal: "email",
    sujet: null,
    modele: "Votre séjour approche.",
    conditions: {},
    actif: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

describe("déplacement : accès et messages", () => {
  it("révoque les accès et déplace les messages sur les nouvelles dates", async () => {
    const repo = new ReservationRepositoryMemoire();
    const existante = await repo.creer({
      tenantId: TENANT,
      logementId: LOGEMENT,
      ref: "resa-t025",
      voyageurs: 2,
      debut: "2026-11-10",
      fin: "2026-11-13",
      montantCentimes: 30_000,
      statut: "confirmee",
    });

    const revoquer = vi.fn().mockResolvedValue({ id: "a1", statut: "revoque" });
    const acces = {
      listerParReservation: vi.fn().mockResolvedValue([{ id: "a1", statut: "actif" }]),
      revoquer,
    } as unknown as AccesSerrureRepository;

    const { reservation: deplacee, accesRevoques } = await new DeplacerReservation(
      repo,
      new BlocageRepositoryMemoire(),
      acces,
    ).executer({
      tenantId: TENANT,
      reservationId: existante.id,
      nouveauDebut: "2026-11-20",
      acteur: "gerante",
    });

    expect(accesRevoques).toBe(1);
    expect(revoquer).toHaveBeenCalledWith(
      TENANT,
      "a1",
      expect.objectContaining({ par: "gerante" }),
    );

    const planifiable = {
      id: deplacee.id,
      ref: deplacee.ref,
      logementId: deplacee.logementId,
      logementNom: "Villa",
      clientNom: "Client",
      clientEmail: "client@test",
      debut: deplacee.debut,
      fin: deplacee.fin,
      statut: deplacee.statut,
    };

    // L'ancienne date de J-7 (2026-11-03) ne déclenche plus rien…
    expect(
      declenchementsDu("2026-11-03", [planifiable], [automatisationJ7()]),
    ).toHaveLength(0);
    // … et la nouvelle (2026-11-13, 7 jours avant le 20) déclenche.
    const nouveaux = declenchementsDu(
      "2026-11-13",
      [planifiable],
      [automatisationJ7()],
    );
    expect(nouveaux).toHaveLength(1);
    expect(nouveaux[0]?.reservation.debut).toBe("2026-11-20");
  });
});
