/**
 * FR-055 — vérification d'identité du voyageur.
 *
 * La vérification s'appuie sur la fiche de police : chaque personne hébergée
 * possède déjà une fiche (nom, prénoms, naissance, nationalité, domicile).
 * L'exploitant contrôle la pièce d'identité en présence du voyageur, puis
 * marque la fiche « vérifiée » ou la refuse avec un motif.
 *
 * Aucune copie de pièce d'identité n'est stockée : seuls le statut, l'auteur et
 * l'horodatage de la vérification sont conservés, avec la fiche (purge 6 mois).
 */

import { ErreurMetier } from "./erreurs";

export const STATUTS_VERIFICATION_IDENTITE = [
  "non_verifiee",
  "verifiee",
  "refusee",
] as const;

export type StatutVerificationIdentite =
  (typeof STATUTS_VERIFICATION_IDENTITE)[number];

export function statutVerificationValide(
  statut: string,
): statut is StatutVerificationIdentite {
  return (STATUTS_VERIFICATION_IDENTITE as readonly string[]).includes(statut);
}

export interface FicheAVerifier {
  id: string;
  tenantId: string;
  reservationId: string;
  ref: string;
  nom: string;
  prenoms: string;
  nationalite: string;
  dateNaissance: string;
  lieuNaissance: string;
  domicile: string;
  telephone: string;
  email: string | null;
  verificationStatut: StatutVerificationIdentite;
  verifieLe: Date | null;
  verifiePar: string | null;
  motifRefus: string | null;
}

export interface DecisionVerification {
  statut: Extract<StatutVerificationIdentite, "verifiee" | "refusee">;
  motifRefus?: string | null;
  verifiePar: string;
  verifieLe: Date;
}

export interface FicheVerifiee {
  statut: "verifiee";
  verifieLe: Date;
  verifiePar: string;
  motifRefus: null;
}

export interface FicheRefusee {
  statut: "refusee";
  verifieLe: Date;
  verifiePar: string;
  motifRefus: string;
}

export type MiseAJourVerification = FicheVerifiee | FicheRefusee;

/** Une fiche incomplète ne peut pas être vérifiée : le contrôle serait vide. */
export function ficheComplete(
  fiche: Pick<
    FicheAVerifier,
    | "nom"
    | "prenoms"
    | "nationalite"
    | "dateNaissance"
    | "lieuNaissance"
    | "domicile"
    | "telephone"
  >,
): boolean {
  const texte = (valeur: string, min: number, max: number) => {
    const propre = valeur.trim();
    return propre.length >= min && propre.length <= max;
  };
  return (
    texte(fiche.nom, 2, 120) &&
    texte(fiche.prenoms, 2, 120) &&
    texte(fiche.nationalite, 2, 80) &&
    /^\d{4}-\d{2}-\d{2}$/.test(fiche.dateNaissance) &&
    texte(fiche.lieuNaissance, 2, 160) &&
    texte(fiche.domicile, 5, 240) &&
    fiche.telephone.replace(/[^\d]/g, "").length >= 6
  );
}

/**
 * Valide une décision d'exploitant.
 *
 * - une fiche incomplète ne peut jamais être vérifiée ;
 * - un refus exige un motif de 3 à 240 caractères ;
 * - l'auteur et l'horodatage sont obligatoires (traçabilité).
 */
export function validerDecisionVerification(
  fiche: Pick<
    FicheAVerifier,
    | "nom"
    | "prenoms"
    | "nationalite"
    | "dateNaissance"
    | "lieuNaissance"
    | "domicile"
    | "telephone"
  >,
  decision: DecisionVerification,
): MiseAJourVerification {
  if (!decision.verifiePar?.trim()) {
    throw new ErreurMetier(
      "VERIFICATION_IDENTITE_INVALIDE",
      "L'auteur de la vérification est obligatoire.",
    );
  }
  if (
    !(decision.verifieLe instanceof Date) ||
    Number.isNaN(decision.verifieLe.getTime())
  ) {
    throw new ErreurMetier(
      "VERIFICATION_IDENTITE_INVALIDE",
      "La date de vérification est invalide.",
    );
  }
  if (decision.statut === "verifiee") {
    if (!ficheComplete(fiche)) {
      throw new ErreurMetier(
        "VERIFICATION_IDENTITE_INVALIDE",
        "La fiche de police est incomplète : vérifiez les informations avant de valider l'identité.",
      );
    }
    return {
      statut: "verifiee",
      verifieLe: decision.verifieLe,
      verifiePar: decision.verifiePar.trim(),
      motifRefus: null,
    };
  }
  if (decision.statut !== "refusee") {
    throw new ErreurMetier(
      "VERIFICATION_IDENTITE_INVALIDE",
      "Décision de vérification inconnue.",
    );
  }
  const motif = (decision.motifRefus ?? "").trim();
  if (motif.length < 3 || motif.length > 240) {
    throw new ErreurMetier(
      "VERIFICATION_IDENTITE_INVALIDE",
      "Un refus doit porter un motif de 3 à 240 caractères.",
    );
  }
  return {
    statut: "refusee",
    verifieLe: decision.verifieLe,
    verifiePar: decision.verifiePar.trim(),
    motifRefus: motif,
  };
}

/** Une fiche déjà vérifiée n'a pas besoin d'une nouvelle décision. */
export function verificationAttendue(
  statut: StatutVerificationIdentite,
): boolean {
  return statut !== "verifiee";
}

export function compterVerifications(
  fiches: readonly Pick<FicheAVerifier, "verificationStatut">[],
): {
  total: number;
  verifiees: number;
  refusees: number;
  enAttente: number;
} {
  let verifiees = 0;
  let refusees = 0;
  let enAttente = 0;
  for (const fiche of fiches) {
    if (fiche.verificationStatut === "verifiee") verifiees += 1;
    else if (fiche.verificationStatut === "refusee") refusees += 1;
    else enAttente += 1;
  }
  return { total: fiches.length, verifiees, refusees, enAttente };
}
