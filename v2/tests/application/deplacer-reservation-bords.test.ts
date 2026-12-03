import { describe, expect, it, vi } from "vitest";
import { DeplacerReservation } from "@/application/use-cases/deplacer-reservation";
import type { ReservationRepository } from "@/application/ports/reservation-repository";
import { BlocageRepositoryMemoire } from "../helpers/blocage-repository-memoire";
import { ReservationRepositoryMemoire } from "../helpers/reservation-repository-memoire";

/**
 * Déplacement de séjour — cas limites (couverture 100 %, FR-030) : déplacement
 * qui échoue au dépôt et résultat sans motif explicite.
 */

const tenantId = "11111111-1111-4111-8111-111111111111";
const logementId = "22222222-aaaa-4bbb-8ccc-2222-4222-8222-222222222222";

async function creerBase(repo: ReservationRepositoryMemoire) {
  return repo.creer({
    tenantId,
    logementId,
    ref: "resa-bords-001",
    voyageurs: 2,
    debut: "2026-11-10",
    fin: "2026-11-13",
    montantCentimes: 30_000,
  });
}

describe("DeplacerReservation — cas limites", () => {
  it("signale l'échec quand le dépôt ne déplace pas la réservation", async () => {
    const repo = new ReservationRepositoryMemoire();
    const existante = await creerBase(repo);
    const partiel = {
      trouverParId: repo.trouverParId.bind(repo),
      listerChevauchements: repo.listerChevauchements.bind(repo),
      deplacer: async () => null,
    } as unknown as ReservationRepository;

    await expect(
      new DeplacerReservation(partiel, new BlocageRepositoryMemoire()).executer({
        tenantId,
        reservationId: existante.id,
        nouveauDebut: "2026-11-20",
      }),
    ).rejects.toMatchObject({ code: "RESERVATION_INTROUVABLE" });
  });

  it("replie sur dates_invalides quand le domaine ne fournit pas de motif", async () => {
    const repo = new ReservationRepositoryMemoire();
    const existante = await creerBase(repo);
    // Un domaine factice renvoie un refus sans motif : le cas d'usage doit
    // replier sur dates_invalides pour rester total (garde défensive).
    vi.resetModules();
    vi.doMock("@/domain/planning-vue", async (importOriginal) => {
      const original = await importOriginal<typeof import("@/domain/planning-vue")>();
      return {
        ...original,
        validerDeplacement: () => ({ ok: false, debut: "2026-11-20", fin: "" }),
      };
    });
    const { DeplacerReservation: Cas } = await import(
      "@/application/use-cases/deplacer-reservation"
    );
    const uc = new Cas(repo, new BlocageRepositoryMemoire());

    await expect(
      uc.executer({
        tenantId,
        reservationId: existante.id,
        nouveauDebut: "2026-11-20",
      }),
    ).rejects.toMatchObject({ code: "RESERVATION_DATES_INVALIDES" });
    vi.doUnmock("@/domain/planning-vue");
    vi.resetModules();
  });
});
