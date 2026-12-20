import { ajouterJours, nuitsEntre } from "@/domain/calendrier";
import { ErreurMetier } from "@/domain/erreurs";
import { capaciteDepassee } from "@/domain/logement";
import { devisDirect, type DevisDirect } from "@/domain/reservation-directe";
import { motifSejourRefuse } from "@/domain/restriction-sejour";
import { jourParis } from "@/lib/date-paris";
import type { Reservation } from "@/domain/reservation";
import type { BlocageRepository } from "../ports/blocage-repository";
import type {
  EcheancePaiement,
  EcheanceSansReservation,
} from "../ports/echeances-paiement-repository";
import type { LogementRepository } from "../ports/logement-repository";
import type { ReservationRepository } from "../ports/reservation-repository";
import type { RestrictionSejourRepository } from "../ports/restriction-sejour-repository";
import type { TarifRepository } from "../ports/tarif-repository";
import type { TarificationRepository } from "../ports/tarification-repository";
import { appliquerReglesPrix, appliquerRemiseSejourTarifs, choisirRemiseSejour } from "../prix-effectifs";
import { CreerReservation } from "./creer-reservation";

export interface DemanderReservationInput {
  tenantId: string;
  logementId: string;
  ref: string;
  clientNom: string;
  clientEmail: string;
  /** Langue du voyageur pour les e-mails ; défaut français. */
  langue?: string;
  voyageurs: number;
  debut: string;
  fin: string;
  aujourdhui?: string;
  /** Total imposé par l'appelant (taxe, remise) ; sinon total des nuitées. */
  totalCentimes?: number;
  /** Attribution : `direct`, `widget`, `utm:...`, `promo:...`. */
  source?: string;
  /** Instantané = confirmée ; sur demande = brouillon. */
  statut?: "brouillon" | "confirmee";
  /** T042 : échéances à créer avec la réservation, dans la même transaction. */
  echeances?: readonly EcheanceSansReservation[];
}

export type DemandeReservation = {
  reservation: Reservation;
  devis: DevisDirect;
  /** Échéances créées atomiquement avec la réservation, si le dépôt le permet. */
  echeancesCreees?: EcheancePaiement[];
};

export class DemanderReservationDirecte {
  constructor(
    private readonly tarifs: TarifRepository,
    private readonly reservations: ReservationRepository,
    private readonly blocages: BlocageRepository,
    private readonly logements: LogementRepository,
    private readonly restrictions: RestrictionSejourRepository,
    /** Optionnel : saisons et last-minute. Sans dépôt, prix de base inchangés. */
    private readonly regles?: TarificationRepository,
  ) {}

  /**
   * Valide le séjour et calcule le devis des nuitées sans créer la réservation.
   * Permet à `ReserverDirect` d'ajouter taxe et remise avant l'écriture.
   */
  async preparer(input: DemanderReservationInput): Promise<DevisDirect> {
    const nom = input.clientNom.trim();
    const email = input.clientEmail.trim().toLowerCase();

    if (nom.length < 2 || nom.length > 120) {
      throw new ErreurMetier(
        "NOM_INVALIDE",
        "Le nom doit contenir 2 à 120 caractères.",
      );
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      throw new ErreurMetier(
        "EMAIL_INVALIDE",
        "L’adresse email est invalide.",
      );
    }
    const logement = await this.logements.trouverParId(
      input.tenantId,
      input.logementId,
    );
    if (!logement || logement.statut !== "actif") {
      throw new ErreurMetier(
        "LOGEMENT_INTROUVABLE",
        "Ce logement n’est pas disponible à la réservation.",
      );
    }
    if (capaciteDepassee(logement.capaciteMax, input.voyageurs)) {
      throw new ErreurMetier(
        "VOYAGEURS_INVALIDE",
        `Ce logement accueille au plus ${logement.capaciteMax} voyageur${
          logement.capaciteMax! > 1 ? "s" : ""
        }.`,
      );
    }

    const cutoffJours = logement.cutoffJours ?? 0;
    if (cutoffJours > 0) {
      const limite = ajouterJours(
        input.aujourdhui ?? jourParis(),
        cutoffJours,
      );
      if (input.debut < limite) {
        throw new ErreurMetier(
          "CUTOFF",
          `Les arrivées à moins de ${cutoffJours} jour${
            cutoffJours > 1 ? "s" : ""
          } ne sont pas autorisées.`,
        );
      }
    }

    const regles = await this.restrictions.listerParPeriode(
      input.tenantId,
      input.logementId,
      input.debut,
      input.fin,
    );
    const motif = motifSejourRefuse(regles, input.debut, input.fin);
    if (motif) {
      throw new ErreurMetier("SEJOUR_NON_AUTORISE", motif);
    }

    const bufferJours = logement?.bufferJours ?? 0;
    if (bufferJours > 0) {
      const debutAvecBuffer = ajouterJours(input.debut, -bufferJours);
      const finAvecBuffer = ajouterJours(input.fin, bufferJours);
      const proche =
        (await this.reservations.chevauche(
          input.tenantId,
          input.logementId,
          debutAvecBuffer,
          input.fin,
        )) ||
        (await this.reservations.chevauche(
          input.tenantId,
          input.logementId,
          input.debut,
          finAvecBuffer,
        )) ||
        (await this.blocages.chevauche(
          input.tenantId,
          input.logementId,
          debutAvecBuffer,
          input.fin,
        )) ||
        (await this.blocages.chevauche(
          input.tenantId,
          input.logementId,
          input.debut,
          finAvecBuffer,
        ));
      if (proche) {
        throw new ErreurMetier(
          "RESERVATION_CHEVAUCHE",
          `Un délai de préparation de ${bufferJours} jour${
            bufferJours > 1 ? "s" : ""
          } est requis entre deux séjours.`,
        );
      }
    }

    const tousLesTarifs = await this.tarifs.listerParMois(
      input.tenantId,
      input.logementId,
      input.debut,
      input.fin,
    );
    const tarifsAvecRegles = await this.appliquerRegles(
      input,
      tousLesTarifs.filter((tarif) => tarif.date < input.fin),
    );
    return devisDirect(
      input.debut,
      input.fin,
      tarifsAvecRegles.map((tarif) => ({
        date: tarif.date,
        prixCentimes: tarif.prixCentimes,
        prixParPersonneCentimes: tarif.prixParPersonneCentimes ?? undefined,
        personnesIncluses: tarif.personnesIncluses,
        detail: (tarif as { detail?: string[] }).detail,
      })),
      { voyageurs: input.voyageurs },
    );
  }

  /**
   * Applique saisons, last-minute, gap nights, remise long séjour et plancher
   * au prix de base de chaque nuit. Sans dépôt de règles, les tarifs sont
   * rendus tels quels.
   */
  private async appliquerRegles(
    input: DemanderReservationInput,
    tarifs: Awaited<ReturnType<TarifRepository["listerParMois"]>>,
  ) {
    if (!this.regles) return tarifs;
    const [
      saisons,
      reglesLastMinute,
      reglesGap,
      remisesSejour,
      plancherCentimes,
    ] = await Promise.all([
      this.regles.listerSaisons(input.tenantId, input.logementId),
      this.regles.listerReglesLastMinute(input.tenantId, input.logementId),
      this.regles.listerReglesGap(input.tenantId, input.logementId),
      this.regles.listerRemisesSejour(input.tenantId, input.logementId),
      this.regles.lirePlancher(input.tenantId, input.logementId),
    ]);
    if (
      saisons.length === 0 &&
      reglesLastMinute.length === 0 &&
      reglesGap.length === 0 &&
      remisesSejour.length === 0
    ) {
      return tarifs;
    }
    const aujourdHui = input.aujourdhui ?? jourParis();

    // Les trous se détectent avec les séjours voisins, pas seulement avec la
    // demande : on charge une quinzaine de jours autour du séjour.
    let occupations: { debut: string; fin: string }[] = [];
    if (reglesGap.length > 0) {
      const fenetreDebut = ajouterJours(input.debut, -14);
      const fenetreFin = ajouterJours(input.fin, 14);
      const [reservations, blocages, logement] = await Promise.all([
        this.reservations.listerParMois(
          input.tenantId,
          fenetreDebut,
          fenetreFin,
        ),
        this.blocages.listerParMois(input.tenantId, fenetreDebut, fenetreFin),
        this.logements.trouverParId(input.tenantId, input.logementId),
      ]);
      const bufferJours = logement?.bufferJours ?? 0;
      occupations = [
        ...reservations
          .filter(
            (reservation) =>
              reservation.logementId === input.logementId &&
              reservation.statut !== "annulee",
          )
          .map((reservation) => ({
            debut: reservation.debut,
            fin: ajouterJours(reservation.fin, logement?.bufferJours ?? 0),
          })),
        ...blocages
          .filter((blocage) => blocage.logementId === input.logementId)
          .map((blocage) => ({
            debut: blocage.debut,
            fin: ajouterJours(blocage.fin, logement?.bufferJours ?? 0),
          })),
      ];
    }

    const avecRegles = appliquerReglesPrix(tarifs, {
      saisons,
      reglesLastMinute,
      reglesGap,
      occupations,
      plancherCentimes,
      logementId: input.logementId,
      aujourdHui,
    });

    const nuits = nuitsEntre(input.debut, input.fin);
    const remise = choisirRemiseSejour(remisesSejour, nuits);
    if (!remise) return avecRegles;
    return appliquerRemiseSejourTarifs(
      avecRegles,
      nuits,
      remise,
      plancherCentimes > 0 ? plancherCentimes : 1,
    );
  }

  async executer(input: DemanderReservationInput): Promise<DemandeReservation> {
    const nom = input.clientNom.trim();
    const email = input.clientEmail.trim().toLowerCase();
    const devis = await this.preparer(input);
    const total = input.totalCentimes ?? devis.totalCentimes;
    if (!Number.isInteger(total) || total <= 0) {
      throw new ErreurMetier(
        "PAIEMENT_INVALIDE",
        "Le total de la réservation est invalide.",
      );
    }

    const { reservation, echeances } = await new CreerReservation(
      this.reservations,
      this.blocages,
    ).executerComplet({
      tenantId: input.tenantId,
      logementId: input.logementId,
      ref: input.ref,
      clientNom: nom,
      clientEmail: email,
      langue: input.langue,
      voyageurs: input.voyageurs,
      debut: input.debut,
      fin: input.fin,
      montantCentimes: total,
      source: input.source,
      statut: input.statut,
      echeances: input.echeances,
    });

    return { reservation, devis, echeancesCreees: echeances };
  }
}
