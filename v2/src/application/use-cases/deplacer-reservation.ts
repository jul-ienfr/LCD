import { ajouterJours, dateIsoValide } from "@/domain/calendrier";
import { ErreurMetier, type CodeErreurMetier } from "@/domain/erreurs";
import { nuitsSejour } from "@/domain/planning";
import { validerDeplacement } from "@/domain/planning-vue";
import type { Reservation } from "@/domain/reservation";
import type { BlocageRepository } from "../ports/blocage-repository";
import type { ReservationRepository } from "../ports/reservation-repository";

export interface DeplacerReservationInput {
  tenantId: string;
  reservationId: string;
  nouveauDebut: string;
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
 */
export class DeplacerReservation {
  constructor(
    private readonly repo: ReservationRepository,
    private readonly blocages: BlocageRepository,
  ) {}

  async executer(input: DeplacerReservationInput): Promise<Reservation> {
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
    return deplacee;
  }
}
