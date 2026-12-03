import { ajouterJours, dateIsoValide } from "@/domain/calendrier";
import { ErreurMetier, type CodeErreurMetier } from "@/domain/erreurs";
import { nuitsSejour } from "@/domain/planning";
import { validerDeplacement } from "@/domain/planning-vue";
import type { Reservation } from "@/domain/reservation";
import type { AccesSerrureRepository } from "../ports/guides-repository";
import type { BlocageRepository } from "../ports/blocage-repository";
import type { ReservationRepository } from "../ports/reservation-repository";

export interface DeplacerReservationInput {
  tenantId: string;
  reservationId: string;
  nouveauDebut: string;
  /** Acteur du déplacement, pour tracer la révocation des accès. */
  acteur?: string;
}

export interface ResultatDeplacement {
  reservation: Reservation;
  /** Accès serrure révoqués parce qu'ils portaient les anciennes dates. */
  accesRevoques: number;
}

const MESSAGES = {
  introuvable: "Réservation introuvable pour ce tenant.",
  dates_invalides: "La nouvelle date de début est invalide.",
  chevauchement: "Ce logement est déjà occupé sur cette période.",
  blocage: "Ce logement est bloqué sur cette période.",
} as const;

/**
 * FR-057 — déplace un séjour en conservant sa durée, après contrôle
 * d'anti-chevauchement (séjours et blocages) et de propriété du tenant.
 *
 * Spec 008, FR-009 : un déplacement invalide la fenêtre des accès serrure. Un
 * code posé avec les anciennes dates resterait actif ailleurs ; il est donc
 * révoqué. Il n'est **pas** recréé ici : la création d'accès est un geste
 * séparé (J-7), et la reproduire ici ouvrirait une porte sur un séjour non
 * confirmé.
 */
export class DeplacerReservation {
  constructor(
    private readonly repo: ReservationRepository,
    private readonly blocages: BlocageRepository,
    private readonly accesSerrure?: AccesSerrureRepository,
  ) {}

  async executer(input: DeplacerReservationInput): Promise<ResultatDeplacement> {
    const existante = await this.repo.trouverParId(
      input.tenantId,
      input.reservationId,
    );
    if (!existante) {
      throw new ErreurMetier("RESERVATION_INTROUVABLE", MESSAGES.introuvable);
    }
    if (!dateIsoValide(input.nouveauDebut)) {
      throw new ErreurMetier(
        "RESERVATION_DATES_INVALIDES",
        MESSAGES.dates_invalides,
      );
    }

    const nuits = nuitsSejour(existante.debut, existante.fin);
    const finCible = ajouterJours(input.nouveauDebut, nuits);
    const [reservations, blocages] = await Promise.all([
      this.repo.listerChevauchements(
        input.tenantId,
        existante.logementId,
        input.nouveauDebut,
        finCible,
      ),
      this.blocages.listerParMois(
        input.tenantId,
        input.nouveauDebut,
        finCible,
      ),
    ]);

    const resultat = validerDeplacement({
      reservation: existante,
      nouveauDebut: input.nouveauDebut,
      reservations: [...reservations, existante],
      blocages,
    });
    if (!resultat.ok) {
      const motif = resultat.motif ?? "dates_invalides";
      const codes: Record<typeof motif, CodeErreurMetier> = {
        dates_invalides: "RESERVATION_DATES_INVALIDES",
        chevauchement: "RESERVATION_CHEVAUCHEMENT",
        blocage: "RESERVATION_BLOCAGE",
      };
      throw new ErreurMetier(codes[motif], MESSAGES[motif]);
    }

    const deplacee = await this.repo.deplacer(
      input.tenantId,
      existante.id,
      resultat.debut,
      resultat.fin,
    );
    if (!deplacee) {
      throw new ErreurMetier("RESERVATION_INTROUVABLE", MESSAGES.introuvable);
    }

    const accesRevoques = await this.revoquerAccesAncienneDate(
      input.tenantId,
      existante.id,
      input.acteur ?? "deplacement",
    );

    return { reservation: deplacee, accesRevoques };
  }

  /**
   * Révoque les accès actifs : ils portent les anciennes dates, donc ils
   * ouvrent au mauvais moment. Même règle qu'à l'annulation.
   */
  private async revoquerAccesAncienneDate(
    tenantId: string,
    reservationId: string,
    par: string,
  ): Promise<number> {
    if (!this.accesSerrure) return 0;
    const actifs = (await this.accesSerrure.listerParReservation(
      tenantId,
      reservationId,
    )).filter((acces) => acces.statut === "actif");
    let revoques = 0;
    for (const acces of actifs) {
      const resultat = await this.accesSerrure.revoquer(tenantId, acces.id, {
        par,
      });
      if (resultat) revoques += 1;
    }
    return revoques;
  }
}
