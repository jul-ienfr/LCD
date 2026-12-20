import {
  aplatirPieces,
  checklistDepuisReferentiel,
  refMenageValide,
  statutMenageValide,
  validerMenage,
  validerEvaluationMenage,
  type Menage,
} from "@/domain/menage";
import { ajouterJours } from "@/domain/calendrier";
import { ErreurMetier } from "@/domain/erreurs";
import { jourParis } from "@/lib/date-paris";
import type { ConsommablesRepository } from "../ports/consommables-repository";
import type { LogementRepository } from "../ports/logement-repository";
import type { MenageReferentielRepository } from "../ports/menage-referentiel-repository";
import type { MenagesRepository } from "../ports/menages-repository";
import type { ReservationRepository } from "../ports/reservation-repository";
import { ConfigurerReferentielMenage } from "./menage-referentiel";
import { ConsommerRotation } from "./stocks";

export interface PlanifierMenageInput {
  tenantId: string;
  logementId: string;
  reservationId?: string | null;
  ref: string;
  date: string;
  notes?: string;
  taches?: readonly { piece?: string; libelle: string; fait?: boolean }[];
}

export class PlanifierMenage {
  constructor(
    private readonly menages: MenagesRepository,
    private readonly reservations: ReservationRepository,
    private readonly logements: LogementRepository,
    private readonly referentiels: MenageReferentielRepository,
  ) {}

  async executer(input: PlanifierMenageInput): Promise<Menage> {
    if (!refMenageValide(input.ref)) {
      throw new ErreurMetier("MENAGE_INVALIDE", "La référence est invalide.");
    }
    const existant = await this.menages.trouverParRef(
      input.tenantId,
      input.ref,
    );
    if (existant) return existant;

    const logement = await this.logements.trouverParId(
      input.tenantId,
      input.logementId,
    );
    if (!logement) {
      throw new ErreurMetier("MENAGE_INVALIDE", "Logement introuvable.");
    }

    const reservationId = input.reservationId?.trim() || null;
    if (reservationId) {
      const reservation = await this.reservations.trouverParId(
        input.tenantId,
        reservationId,
      );
      if (!reservation || reservation.logementId !== input.logementId) {
        throw new ErreurMetier(
          "MENAGE_INVALIDE",
          "Séjour introuvable pour ce logement.",
        );
      }
    }

    // FR-035 : sans checklist fournie, le ménage part du référentiel du
    // logement (ou du modèle LCD Parc s'il n'a jamais été configuré). La
    // checklist est copiée : cocher un ménage ne touche jamais le modèle.
    const taches =
      input.taches ??
      aplatirPieces(
        checklistDepuisReferentiel(
          (
            await new ConfigurerReferentielMenage(this.referentiels).lister(
              input.tenantId,
              input.logementId,
            )
          ).pieces,
        ),
      );

    const valide = validerMenage({
      date: input.date,
      notes: input.notes,
      taches,
    });

    return this.menages.creer({
      tenantId: input.tenantId,
      logementId: input.logementId,
      reservationId,
      ref: input.ref,
      statut: "planifie",
      ...valide,
    });
  }
}

export interface EnregistrerMenageInput {
  tenantId: string;
  id: string;
  statut: string;
  notes?: string;
  taches: readonly { piece?: string; libelle: string; fait?: boolean }[];
  qui: string;
  /** Horodatage injectable : la règle « fait le jour prévu » est testable. */
  maintenant?: Date;
}

function heureParis(date: Date): string {
  return new Intl.DateTimeFormat("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Europe/Paris",
  }).format(date);
}

function heureSaisieValide(heure: string | null | undefined): string | null {
  const propre = (heure ?? "").trim().replace("h", ":");
  return /^\d{2}:\d{2}$/.test(propre) ? propre : null;
}

export class EnregistrerMenage {
  constructor(
    private readonly menages: MenagesRepository,
    private readonly consommables: ConsommablesRepository,
    /** Fournis par l'écran pour vérifier l'occupation et le check-in suivant. */
    private readonly reservations?: ReservationRepository,
    private readonly logements?: LogementRepository,
  ) {}

  async executer(input: EnregistrerMenageInput): Promise<Menage> {
    const menage = await this.menages.trouverParId(input.tenantId, input.id);
    if (!menage) {
      throw new ErreurMetier("MENAGE_INVALIDE", "Ménage introuvable.");
    }
    if (!statutMenageValide(input.statut)) {
      throw new ErreurMetier("MENAGE_INVALIDE", "Le statut est invalide.");
    }

    const valide = validerMenage({
      date: menage.date,
      notes: input.notes ?? menage.notes,
      taches: input.taches,
    });

    const etaitFait = menage.statut === "fait";
    let faitLe: Date | null | undefined;
    let probleme: string | null | undefined;

    // La validation tardive n'est pas refusée : elle est enregistrée et un
    // problème explicite est conservé pour que l'équipe puisse corriger.
    if (input.statut === "fait" && !etaitFait) {
      const maintenant = input.maintenant ?? new Date();
      faitLe = maintenant;
      const problemes: string[] = [];
      const jour = jourParis(maintenant);
      if (jour > menage.date) {
        problemes.push(
          `Ménage validé le ${jour} après la date prévue du ${menage.date}.`,
        );
      }
      if (this.reservations && this.logements) {
        const logement = await this.logements.trouverParId(
          input.tenantId,
          menage.logementId,
        );
        const chevauchements = await this.reservations.listerChevauchements(
          input.tenantId,
          menage.logementId,
          menage.date,
          ajouterJours(menage.date, 1),
        );
        const suivant = chevauchements.find(
          (reservation) =>
            reservation.id !== menage.reservationId &&
            reservation.statut !== "annulee" &&
            reservation.debut <= menage.date,
        );
        if (suivant) {
          if (suivant.debut < menage.date) {
            problemes.push(
              "Un voyageur était déjà dans le logement : le ménage a été fait après son arrivée.",
            );
          } else {
            const checkin = heureSaisieValide(logement?.checkinHeure);
            if (checkin && heureParis(maintenant) >= checkin) {
              problemes.push(
                `Ménage validé après le check-in de ${checkin} du voyageur suivant.`,
              );
            }
          }
        }
      }
      probleme = problemes.length > 0 ? problemes.join(" ") : null;
    } else if (input.statut !== "fait") {
      faitLe = null;
      probleme = null;
    }

    const misAJour = await this.menages.mettreAJour(input.tenantId, menage.id, {
      statut: input.statut,
      notes: valide.notes,
      taches: valide.taches,
      faitLe,
      probleme,
    });

    if (input.statut === "fait" && !etaitFait) {
      await new ConsommerRotation(this.consommables).executer({
        tenantId: input.tenantId,
        logementId: menage.logementId,
        qui: input.qui.trim() || "inconnu",
        ref: `menage-${menage.ref}`,
      });
    }

    return misAJour;
  }
}

export interface EvaluerMenageInput {
  tenantId: string;
  id: string;
  score: number | null;
  coutCentimes: number | null;
  dureeMinutes: number | null;
}

export class EvaluerMenage {
  constructor(private readonly menages: MenagesRepository) {}

  async executer(input: EvaluerMenageInput): Promise<Menage> {
    const menage = await this.menages.trouverParId(input.tenantId, input.id);
    if (!menage) {
      throw new ErreurMetier("MENAGE_INVALIDE", "Ménage introuvable.");
    }
    if (menage.statut !== "fait") {
      throw new ErreurMetier(
        "MENAGE_INVALIDE",
        "Un ménage doit être marqué fait avant d’être évalué.",
      );
    }
    const valeurs = validerEvaluationMenage({
      score: input.score,
      coutCentimes: input.coutCentimes,
      dureeMinutes: input.dureeMinutes,
    });
    return this.menages.evaluer(input.tenantId, input.id, valeurs);
  }
}
