import type { Reservation } from "@/domain/reservation";
import type {
  EcheancePaiement,
  EcheanceSansReservation,
} from "./echeances-paiement-repository";

export interface CreerReservationData {
  tenantId: string;
  logementId: string;
  ref: string;
  clientNom?: string;
  clientEmail?: string;
  /** Langue du voyageur pour les e-mails ; défaut français. */
  langue?: string;
  voyageurs: number;
  debut: string;
  fin: string;
  montantCentimes: number;
  source?: string;
  statut?: Reservation["statut"];
}

/** Critères SQL partagés par les listes et les compteurs (FR-026). */
export interface FiltreReservations {
  logementId?: string;
  /** Chevauchement avec la période [debut, fin). */
  periode?: { debut: string; fin: string };
  /** Séjours dont la fin est postérieure ou égale à cette date. */
  finMin?: string;
  /** Séjours dont le début est antérieur ou égal à cette date. */
  debutMax?: string;
  statut?: Reservation["statut"];
  /** Recherche ref / client / email / logement, appliquée en SQL. */
  recherche?: string;
}

export type OrdreReservations = "debut-asc" | "debut-desc" | "fin-asc";

export interface OptionsListeReservations extends FiltreReservations {
  limite: number;
  decalage: number;
  ordre?: OrdreReservations;
}

export interface ReservationRepository {
  creer(data: CreerReservationData): Promise<Reservation>;
  /**
   * Crée la réservation et ses échéances dans une seule transaction (T042).
   * Optionnel : les dépôts mémoire qui ne gèrent pas les échéances gardent
   * l'ancien chemin séquentiel.
   */
  creerAvecEcheances?(
    data: CreerReservationData,
    echeances: readonly EcheanceSansReservation[],
  ): Promise<{ reservation: Reservation; echeances: EcheancePaiement[] }>;
  listerParMois(
    tenantId: string,
    debut: string,
    fin: string,
    zoneId?: string,
  ): Promise<Reservation[]>;
  /** Liste paginée côté SQL : aucun écran ne charge tout le tenant. */
  listerPage(
    tenantId: string,
    options: OptionsListeReservations,
  ): Promise<Reservation[]>;
  /** Total correspondant au même filtre, pour la pagination. */
  compter(tenantId: string, filtre?: FiltreReservations): Promise<number>;
  /** Recherche bornée, appliquée en SQL (tableau de bord). */
  rechercher(tenantId: string, terme: string, limite: number): Promise<Reservation[]>;
  /** Charge uniquement les réservations référencées (jointures d'écran). */
  listerParIds(tenantId: string, ids: readonly string[]): Promise<Reservation[]>;
  chevauche(
    tenantId: string,
    logementId: string,
    debut: string,
    fin: string,
  ): Promise<boolean>;
  trouverParId(
    tenantId: string,
    id: string,
  ): Promise<Reservation | null>;
  trouverParRef(tenantId: string, ref: string): Promise<Reservation | null>;
  listerTous(tenantId: string): Promise<Reservation[]>;
  /** Séjours non annulés chevauchant [debut, fin) pour un logement. */
  listerChevauchements(
    tenantId: string,
    logementId: string,
    debut: string,
    fin: string,
  ): Promise<Reservation[]>;
  /** FR-057 : déplace un séjour en conservant ses autres champs. */
  deplacer(
    tenantId: string,
    id: string,
    debut: string,
    fin: string,
  ): Promise<Reservation | null>;
  confirmerDepart(
    tenantId: string,
    id: string,
    note: string | null,
  ): Promise<Reservation | null>;
  annuler(tenantId: string, id: string): Promise<Reservation | null>;
}
