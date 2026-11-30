/**
 * Calcul commun aux exports directs CSV/PDF d'un relevé propriétaire.
 *
 * Ces exports historiques ne passent pas par le relevé archivé : ils doivent
 * néanmoins reprendre les dépenses (FR-048) avec exactement la même règle
 * d'imputation, sans compter plusieurs fois une charge propriétaire.
 */
import { montantCommission } from "@/domain/commission";
import {
  depensesPourLogement,
  repartirDepensesProprietaire,
  type DepenseImputable,
} from "@/domain/depense";

export interface LogementReleveDirect {
  id: string;
  nom: string;
}

export interface AssignationReleveDirect {
  logementId: string;
  userId: string;
  commissionBp: number;
  chargesMensuellesCentimes: number;
}

export interface ReservationReleveDirect {
  logementId: string;
  statut: string;
  montantCentimes: number;
}

export interface LigneReleveDirect {
  logement: string;
  sejours: number;
  caCentimes: number;
  commissionCentimes: number;
  chargesCentimes: number;
  netCentimes: number;
}

export interface CalculReleveDirect {
  lignes: LigneReleveDirect[];
  totalCaCentimes: number;
  totalCommissionCentimes: number;
  totalChargesCentimes: number;
  totalNetCentimes: number;
}

export function calculerReleveDirect(input: {
  logements: readonly LogementReleveDirect[];
  reservations: readonly ReservationReleveDirect[];
  assignations: readonly AssignationReleveDirect[];
  depenses: readonly DepenseImputable[];
  premierJour: string;
  dernierJour: string;
}): CalculReleveDirect {
  const ids = new Set(input.logements.map((logement) => logement.id));
  const assignations = input.assignations.filter((assignation) =>
    ids.has(assignation.logementId),
  );
  const commissionParLogement = new Map(
    assignations.map((assignation) => [
      assignation.logementId,
      assignation.commissionBp,
    ]),
  );
  const chargesMandatParLogement = new Map(
    assignations.map((assignation) => [
      assignation.logementId,
      assignation.chargesMensuellesCentimes,
    ]),
  );

  // Chaque propriétaire reçoit une seule fois ses dépenses communes, réparties
  // entre ses seuls biens présents dans cet export (utile à la vue staff).
  const biensParProprietaire = new Map<string, string[]>();
  for (const assignation of assignations) {
    const biens = biensParProprietaire.get(assignation.userId) ?? [];
    if (!biens.includes(assignation.logementId)) {
      biens.push(assignation.logementId);
    }
    biensParProprietaire.set(assignation.userId, biens);
  }
  const depensesParLogement = new Map<string, number>();
  for (const [proprietaireId, biens] of biensParProprietaire) {
    for (const [logementId, montant] of repartirDepensesProprietaire(
      input.depenses,
      biens,
      proprietaireId,
      input.premierJour,
      input.dernierJour,
    )) {
      depensesParLogement.set(
        logementId,
        (depensesParLogement.get(logementId) ?? 0) + montant,
      );
    }
  }

  const resultat: CalculReleveDirect = {
    lignes: [],
    totalCaCentimes: 0,
    totalCommissionCentimes: 0,
    totalChargesCentimes: 0,
    totalNetCentimes: 0,
  };

  for (const logement of input.logements) {
    const reservations = input.reservations.filter(
      (reservation) => reservation.logementId === logement.id,
    );
    const caCentimes = reservations
      .filter((reservation) => reservation.statut !== "annulee")
      .reduce((total, reservation) => total + reservation.montantCentimes, 0);
    const commissionCentimes = montantCommission(
      caCentimes,
      commissionParLogement.get(logement.id) ?? 0,
    );
    const chargesCentimes =
      (chargesMandatParLogement.get(logement.id) ?? 0) +
      depensesPourLogement(
        input.depenses,
        logement.id,
        input.premierJour,
        input.dernierJour,
      ) +
      (depensesParLogement.get(logement.id) ?? 0);
    const netCentimes = caCentimes - commissionCentimes - chargesCentimes;

    resultat.lignes.push({
      logement: logement.nom,
      sejours: reservations.length,
      caCentimes,
      commissionCentimes,
      chargesCentimes,
      netCentimes,
    });
    resultat.totalCaCentimes += caCentimes;
    resultat.totalCommissionCentimes += commissionCentimes;
    resultat.totalChargesCentimes += chargesCentimes;
    resultat.totalNetCentimes += netCentimes;
  }

  return resultat;
}
