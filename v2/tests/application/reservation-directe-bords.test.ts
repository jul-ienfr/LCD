import { describe, expect, it } from "vitest";
import type { Reservation } from "@/domain/reservation";
import type { Logement } from "@/domain/logement";
import type { Blocage } from "@/domain/blocage";
import type { BlocageRepository } from "@/application/ports/blocage-repository";
import type { LogementRepository } from "@/application/ports/logement-repository";
import type { ReservationRepository } from "@/application/ports/reservation-repository";
import type { TarifRepository } from "@/application/ports/tarif-repository";
import { DemanderReservationDirecte } from "@/application/use-cases/reservation-directe";
import { RestrictionSejourRepositoryMemoire } from "../helpers/restriction-sejour-repository-memoire";

const TARIFS: Array<{ date: string; prixCentimes: number }> = [
  { date: "2026-12-01", prixCentimes: 10_000 },
  { date: "2026-12-02", prixCentimes: 12_000 },
  { date: "2026-12-03", prixCentimes: 12_000 },
  { date: "2099-01-01", prixCentimes: 10_000 },
  { date: "2099-01-02", prixCentimes: 10_000 },
];

function logement(overrides: Partial<Logement> = {}): Logement {
  return {
    id: "l1",
    tenantId: "t1",
    code: "log1",
    nom: "Logement 1",
    coproVerifiee: true,
    strategiePrix: "equilibre",
    publication: "publiee",
    statut: "actif",
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  } as Logement;
}

class TarifsMemoire implements TarifRepository {
  async definir(): Promise<never> {
    throw new Error("non utilisé");
  }
  async definirPlusieurs(): Promise<never> {
    throw new Error("non utilisé");
  }
  async listerParMois() {
    return TARIFS.map((t, i) => ({
      ...t,
      id: `tarif-${i}`,
      tenantId: "t1",
      logementId: "l1",
      prixParPersonneCentimes: null,
      personnesIncluses: 2,
      source: "manuel",
      createdAt: new Date(),
      updatedAt: new Date(),
    }));
  }
  async trouver(): Promise<never> {
    throw new Error("non utilisé");
  }
}

class ReservationsMemoire implements ReservationRepository {
  constructor(private readonly collision: boolean = false) {}
  async creer(data: Parameters<ReservationRepository["creer"]>[0]) {
    const r: Reservation = {
      id: `r-${data.ref}`,
      tenantId: data.tenantId,
      logementId: data.logementId,
      ref: data.ref,
      clientNom: data.clientNom ?? null,
      clientEmail: data.clientEmail ?? null,
      voyageurs: data.voyageurs,
      debut: data.debut,
      fin: data.fin,
      statut: data.statut ?? "brouillon",
      montantCentimes: data.montantCentimes,
      source: data.source ?? "direct",
      fluxIcsId: null,
      departConfirmeLe: null,
      departNote: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    return r;
  }
  async listerParMois(): Promise<Reservation[]> {
    return [];
  }
  async listerPage(): Promise<Reservation[]> {
    return [];
  }
  async compter(): Promise<number> {
    return 0;
  }
  async rechercher(): Promise<Reservation[]> {
    return [];
  }
  async listerParIds(): Promise<Reservation[]> {
    return [];
  }
  async chevauche(): Promise<boolean> {
    return this.collision;
  }
  async trouverParId(): Promise<Reservation | null> {
    return null;
  }
  async trouverParRef(): Promise<Reservation | null> {
    return null;
  }
  async listerTous(): Promise<Reservation[]> {
    return [];
  }
  async listerChevauchements(): Promise<Reservation[]> {
    return [];
  }
  async deplacer(): Promise<Reservation | null> {
    return null;
  }
  async confirmerDepart(): Promise<Reservation | null> {
    return null;
  }
  async annuler(): Promise<Reservation | null> {
    return null;
  }
}

class BlocagesMemoire implements BlocageRepository {
  async creer(): Promise<never> {
    throw new Error("non utilisé");
  }
  async trouverParRef(): Promise<Blocage | null> {
    return null;
  }
  async chevauche(
    _tenantId: string,
    _logementId: string,
    _debut: string,
    _fin: string,
  ): Promise<boolean> {
    return false;
  }
  async listerParMois(): Promise<Blocage[]> {
    return [];
  }
  async listerTous(): Promise<Blocage[]> {
    return [];
  }
}

/** Bloqué uniquement sur la fenêtre postérieure à l'arrivée (fin + buffer). */
class BlocagesApresArrivee extends BlocagesMemoire {
  override async chevauche(
    _t: string,
    _l: string,
    _debut: string,
    fin: string,
  ) {
    // La 4ᵉ vérification du use case : [début, fin + buffer].
    return fin === "2026-12-06";
  }
}

class LogementsMemoire implements LogementRepository {
  constructor(private readonly courant: Logement) {}
  async creer(): Promise<never> {
    throw new Error("non utilisé");
  }
  async listerParTenant() {
    return [this.courant];
  }
  async trouverParCode() {
    return null;
  }
  async trouverParId(_t: string, id: string) {
    return id === this.courant.id ? this.courant : null;
  }
  async mettreAJourGuide() {
    return null;
  }
  async mettreAJourWifiInvite() {
    return null;
  }
  async mettreAJourWifiPrincipal() {
    return null;
  }
  async definirCopro() {
    return null;
  }
  async definirCutoff() {
    return null;
  }
  async definirBuffer() {
    return null;
  }
  async definirStrategiePrix() {
    return null;
  }
  async changerStatut() {
    return null;
  }
  async changerPublication() {
    return null;
  }
}

function creerCas(
  logements: LogementRepository,
  reservations: ReservationRepository = new ReservationsMemoire(),
) {
  return new DemanderReservationDirecte(
    new TarifsMemoire(),
    reservations,
    new BlocagesMemoire(),
    logements,
    new RestrictionSejourRepositoryMemoire(),
  );
}

const base = {
  tenantId: "t1",
  logementId: "l1",
  ref: "DIR-TEST123456",
  clientNom: "Camille Martin",
  clientEmail: "camille@example.test",
  voyageurs: 2,
  debut: "2026-12-01",
  fin: "2026-12-04",
};

describe("DemanderReservationDirecte — bords", () => {
  it("applique le cut-off à partir de la date du jour quand elle n'est pas fournie", async () => {
    const cas = creerCas(
      new LogementsMemoire(logement({ cutoffJours: 2 })),
    );
    // Arrivée lointaine : passe le cut-off évalué sur la date parisienne.
    const { reservation } = await cas.executer({
      ...base,
      ref: "DIR-LOIN123456",
      debut: "2099-01-01",
      fin: "2099-01-03",
    });
    expect(reservation.ref).toBe("DIR-LOIN123456");
  });

  it("message au singulier pour un cut-off d'un jour", async () => {
    const cas = creerCas(
      new LogementsMemoire(logement({ cutoffJours: 1 })),
    );
    await expect(
      cas.executer({ ...base, aujourdhui: "2026-12-01" }),
    ).rejects.toThrow(/moins de 1 jour /);
  });

  it("message au pluriel pour un délai de préparation de plusieurs jours", async () => {
    const cas = creerCas(
      new LogementsMemoire(logement({ bufferJours: 2 })),
      new ReservationsMemoire(true),
    );
    await expect(cas.executer(base)).rejects.toMatchObject({
      code: "RESERVATION_CHEVAUCHE",
      message: expect.stringContaining("2 jours"),
    });
  });

  it("laisse passer un séjour quand le buffer ne rencontre ni réservation ni blocage", async () => {
    const cas = creerCas(
      new LogementsMemoire(logement({ bufferJours: 1 })),
    );
    const { reservation } = await cas.executer({
      ...base,
      ref: "DIR-BUFFERLIBRE",
    });
    expect(reservation.ref).toBe("DIR-BUFFERLIBRE");
  });

  it("détecte un chevauchement de blocage après la date d'arrivée", async () => {
    // La réservation ne chevauche pas, mais un blocage occupe la période
    // tamponnée située après l'arrivée : seule la branche 4 le voit.
    const blocages = new BlocagesApresArrivee();
    const cas = new DemanderReservationDirecte(
      new TarifsMemoire(),
      new ReservationsMemoire(false),
      blocages,
      new LogementsMemoire(logement({ bufferJours: 2 })),
      new RestrictionSejourRepositoryMemoire(),
    );
    await expect(cas.executer(base)).rejects.toMatchObject({
      code: "RESERVATION_CHEVAUCHE",
    });
  });

  it("refuse un total imposé invalide", async () => {
    const cas = creerCas(new LogementsMemoire(logement()));
    await expect(
      cas.executer({ ...base, totalCentimes: 0 }),
    ).rejects.toMatchObject({ code: "PAIEMENT_INVALIDE" });
  });
});

