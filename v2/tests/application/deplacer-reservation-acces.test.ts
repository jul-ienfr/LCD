import { describe, expect, it, vi } from "vitest";
import { DeplacerReservation } from "@/application/use-cases/deplacer-reservation";
import type {
  AccesSerrureRepository,
  AccesSerrureRow,
} from "@/application/ports/guides-repository";
import { BlocageRepositoryMemoire } from "../helpers/blocage-repository-memoire";
import { ReservationRepositoryMemoire } from "../helpers/reservation-repository-memoire";

/**
 * Déplacement de séjour — révocation des accès (spec 008, FR-009, couverture
 * 100 %).
 */

const tenantId = "[CARD_1]-8111-111111111111";
const logementId = "22222222-aaaa-4bbb-8ccc-[PHONE_1]-222222222222";

async function creerBase(repo: ReservationRepositoryMemoire) {
  return repo.creer({
    tenantId,
    logementId,
    ref: "resa-acces-001",
    voyageurs: 2,
    debut: "2026-11-10",
    fin: "2026-11-13",
    montantCentimes: 30_000,
  });
}

function acces(id: string, statut: AccesSerrureRow["statut"]): AccesSerrureRow {
  return { id, statut } as AccesSerrureRow;
}

describe("DeplacerReservation — révocation des accès", () => {
  it("révoque les accès actifs portant les anciennes dates", async () => {
    const repo = new ReservationRepositoryMemoire();
    const existante = await creerBase(repo);
    const revoquer = vi.fn().mockResolvedValue(acces("a1", "revoque"));
    const accesSerrure = {
      listerParReservation: vi
        .fn()
        .mockResolvedValue([acces("a1", "actif"), acces("a2", "revoque")]),
      revoquer,
    } as unknown as AccesSerrureRepository;

    const { accesRevoques } = await new DeplacerReservation(
      repo,
      new BlocageRepositoryMemoire(),
      accesSerrure,
    ).executer({
      tenantId,
      reservationId: existante.id,
      nouveauDebut: "2026-11-20",
      acteur: "gerante",
    });

    expect(accesRevoques).toBe(1);
    expect(revoquer).toHaveBeenCalledWith(
      tenantId,
      "a1",
      expect.objectContaining({ par: "gerante" }),
    );
  });

  it("trace le déplacement par défaut quand aucun acteur n'est fourni", async () => {
    const repo = new ReservationRepositoryMemoire();
    const existante = await creerBase(repo);
    const revoquer = vi.fn().mockResolvedValue(acces("a1", "revoque"));
    const accesSerrure = {
      listerParReservation: vi.fn().mockResolvedValue([acces("a1", "actif")]),
      revoquer,
    } as unknown as AccesSerrureRepository;

    await new DeplacerReservation(
      repo,
      new BlocageRepositoryMemoire(),
      accesSerrure,
    ).executer({
      tenantId,
      reservationId: existante.id,
      nouveauDebut: "2026-11-20",
    });

    expect(revoquer).toHaveBeenCalledWith(
      tenantId,
      "a1",
      expect.objectContaining({ par: "deplacement" }),
    );
  });

  it("ne compte pas un accès que la révocation ne retrouve pas", async () => {
    const repo = new ReservationRepositoryMemoire();
    const existante = await creerBase(repo);
    const accesSerrure = {
      listerParReservation: vi.fn().mockResolvedValue([acces("a1", "actif")]),
      revoquer: vi.fn().mockResolvedValue(null),
    } as unknown as AccesSerrureRepository;

    const { accesRevoques } = await new DeplacerReservation(
      repo,
      new BlocageRepositoryMemoire(),
      accesSerrure,
    ).executer({
      tenantId,
      reservationId: existante.id,
      nouveauDebut: "2026-11-20",
    });

    expect(accesRevoques).toBe(0);
  });

  it("fonctionne sans dépôt d'accès (compatibilité de construction)", async () => {
    const repo = new ReservationRepositoryMemoire();
    const existante = await creerBase(repo);

    const { accesRevoques } = await new DeplacerReservation(
      repo,
      new BlocageRepositoryMemoire(),
    ).executer({
      tenantId,
      reservationId: existante.id,
      nouveauDebut: "2026-11-20",
    });

    expect(accesRevoques).toBe(0);
  });
});