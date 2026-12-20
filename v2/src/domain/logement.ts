import type { Reservation } from "./reservation";
import type { PolitiqueProlongation } from "./ha/politique-tarifaire";
import type { StrategiePrix } from "./strategie-prix";
import type { TenantId } from "./tenant";

export type LogementId = string;
export type StatutLogement = "actif" | "inactif" | "archive";
export type PublicationLogement = "brouillon" | "publiee";
export type ModeReservationLogement = "instant" | "demande";

export interface Logement {
  id: LogementId;
  tenantId: TenantId;
  code: string;
  nom: string;
  /** Site (box HA) auquel le logement est rattaché ; `null` = non rattaché. */
  siteId?: string | null;
  adresse?: string;
  checkinHeure?: string;
  /** Spec 008 : borne de fin de séjour, par logement (défaut 11 h). */
  checkoutHeure?: string;
  /** Spec 008 : comment se facture une nuit de prolongation. */
  prolongationPolitique?: PolitiqueProlongation;
  /** Remise en points de base, utilisée seulement en `degressif`. */
  prolongationRemiseBp?: number;
  checkinInstructions?: string;
  wifiSsid?: string;
  wifiPassword?: string;
  /** Clé WiFi invité posée sur la box : identifiant et expiration connus. */
  wifiInviteExternalId?: string;
  wifiInviteExpireLe?: Date;
  /** Réseau principal de la box (propriétaire), pour la gestion et le staff. */
  wifiPrincipalSsid?: string;
  wifiPrincipalPassword?: string;
  regles?: string;
  urgenceTel?: string;
  guideTexte?: string;
  guideLangueDefaut?: string;
  /** Guide hébergé par un partenaire (Duve, Touch Stay…). */
  guidePartenaireNom?: string;
  guidePartenaireUrl?: string;
  coproVerifiee: boolean;
  coproVerifieeLe?: Date;
  cutoffJours?: number;
  bufferJours?: number;
  strategiePrix: StrategiePrix;
  /** Mode de réservation directe : instantané (paiement à la réservation) ou sur demande. */
  modeReservation?: ModeReservationLogement;
  /** Nombre maximal de voyageurs ; null/absent = non renseigné. */
  capaciteMax?: number | null;
  /** Numéro d'enregistrement de location courte durée (spec 011, FR-015). */
  numeroEnregistrement?: string | null;
  /** Vrai si la commune du logement exige un numéro d'enregistrement. */
  enregistrementObligatoire?: boolean;
  publication: PublicationLogement;
  statut: StatutLogement;
  /** Zone opérationnelle (FR-051), facultative. */
  zoneId?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Code logement : 2 à 32 caractères, minuscules, chiffres, tirets.
 * Il est stable : il sert dans les URLs, les exports et les refs idempotentes.
 */
export function codeLogementValide(code: string): boolean {
  return /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/.test(code);
}

export function nomLogementValide(nom: string): boolean {
  return nom.trim().length >= 2 && nom.trim().length <= 120;
}

/**
 * Capacité maximale d'accueil : 1 à 20 voyageurs. `null` est accepté pour les
 * logements historiques dont la capacité n'est pas renseignée.
 */
export function capaciteMaxValide(valeur: number | null | undefined): boolean {
  return (
    valeur === null ||
    valeur === undefined ||
    (Number.isInteger(valeur) && valeur >= 1 && valeur <= 20)
  );
}

/** Un séjour dépasse-t-il la capacité connue du logement ? */
export function capaciteDepassee(
  capaciteMax: number | null | undefined,
  voyageurs: number,
): boolean {
  return (
    typeof capaciteMax === "number" &&
    Number.isInteger(capaciteMax) &&
    capaciteMax > 0 &&
    voyageurs > capaciteMax
  );
}

/**
 * Numéro d'enregistrement de location courte durée : 4 à 64 caractères,
 * lettres, chiffres, tirets ou barres obliques (les formats varient selon
 * les communes ; on reste large tout en refusant une saisie vide d'espaces
 * ou un texte manifestement invalide).
 */
export function numeroEnregistrementValide(
  valeur: string | null | undefined,
): boolean {
  return (
    typeof valeur === "string" &&
    /^[A-Za-z0-9][A-Za-z0-9/-]{3,63}$/.test(valeur.trim())
  );
}

export type LogementSoumisEnregistrement = Pick<
  Logement,
  "enregistrementObligatoire" | "numeroEnregistrement"
>;

/** Une commune à enregistrement obligatoire exige un numéro valide. */
export function enregistrementValide(
  logement: LogementSoumisEnregistrement,
): boolean {
  return (
    !logement.enregistrementObligatoire ||
    numeroEnregistrementValide(logement.numeroEnregistrement)
  );
}

export type ResultatSaisieEnregistrement =
  | { ok: true; numeroEnregistrement: string | null }
  | { ok: false; motif: "NUMERO_INVALIDE" | "PUBLICATION_INCOMPATIBLE" };

/**
 * Valide la saisie d'enregistrement d'un logement. Une saisie invalide ou
 * incompatible avec une publication en cours est refusée avec un motif, pour
 * que l'écran conserve les valeurs tapées et explique quoi corriger.
 */
export function validerSaisieEnregistrement(input: {
  numeroEnregistrement: string;
  enregistrementObligatoire: boolean;
  publie: boolean;
}): ResultatSaisieEnregistrement {
  const numero = input.numeroEnregistrement.trim();
  const numeroEnregistrement = numero ? numero : null;
  if (numeroEnregistrement && !numeroEnregistrementValide(numeroEnregistrement)) {
    return { ok: false, motif: "NUMERO_INVALIDE" };
  }
  if (
    input.publie &&
    input.enregistrementObligatoire &&
    !numeroEnregistrementValide(numeroEnregistrement)
  ) {
    return { ok: false, motif: "PUBLICATION_INCOMPATIBLE" };
  }
  return { ok: true, numeroEnregistrement };
}

/**
 * Un logement n'est proposé aux voyageurs que s'il est actif, si le règlement
 * de copropriété / l'accord du syndic a été vérifié, s'il est explicitement
 * publié et, dans une commune à enregistrement obligatoire, s'il porte un
 * numéro d'enregistrement valide. La publication est une décision distincte
 * de la création : un logement neuf reste en brouillon.
 */
export function logementPubliable(
  logement: Pick<
    Logement,
    | "statut"
    | "coproVerifiee"
    | "publication"
    | "enregistrementObligatoire"
    | "numeroEnregistrement"
  >,
): boolean {
  return (
    logement.statut === "actif" &&
    logement.coproVerifiee &&
    logement.publication === "publiee" &&
    enregistrementValide(logement)
  );
}

export type MotifRefusPublication =
  | "COPRO_NON_VERIFIEE"
  | "ENREGISTREMENT_MANQUANT"
  | "ENREGISTREMENT_INVALIDE";

/** Motif précis qui empêche la publication, ou `null` si elle est permise. */
export function motifRefusPublication(
  logement: Pick<
    Logement,
    | "statut"
    | "coproVerifiee"
    | "enregistrementObligatoire"
    | "numeroEnregistrement"
  >,
): MotifRefusPublication | null {
  if (logement.statut !== "actif" || !logement.coproVerifiee) {
    return "COPRO_NON_VERIFIEE";
  }
  if (!logement.enregistrementObligatoire) return null;
  if (!logement.numeroEnregistrement?.trim()) return "ENREGISTREMENT_MANQUANT";
  if (!numeroEnregistrementValide(logement.numeroEnregistrement)) {
    return "ENREGISTREMENT_INVALIDE";
  }
  return null;
}

export function peutPublierLogement(
  logement: Pick<
    Logement,
    | "statut"
    | "coproVerifiee"
    | "enregistrementObligatoire"
    | "numeroEnregistrement"
  >,
): boolean {
  return motifRefusPublication(logement) === null;
}

/**
 * L'archivage est doux : le logement et son historique restent en base, mais
 * il disparaît de la réservation publique. Toute réservation non annulée et
 * non terminée qui n'est pas finie bloque l'archivage (brouillon compris),
 * pour ne jamais casser un séjour à venir.
 */
export function reservationsBloquantArchivage(
  reservations: Pick<
    Reservation,
    "logementId" | "debut" | "fin" | "statut" | "ref"
  >[],
  logementId: string,
  aujourdHui: string,
): Pick<Reservation, "logementId" | "debut" | "fin" | "statut" | "ref">[] {
  return reservations.filter(
    (reservation) =>
      reservation.logementId === logementId &&
      reservation.statut !== "annulee" &&
      reservation.statut !== "terminee" &&
      reservation.fin > aujourdHui,
  );
}

export function logementArchive(logement: Pick<Logement, "statut">): boolean {
  return logement.statut === "archive";
}

/**
 * Un guide partenaire est un lien HTTPS externe (Duve, Touch Stay, site
 * propriétaire…). On refuse les identifiants dans l'URL et les schémas qui
 * permettraient d'injecter du script.
 */
export function urlGuidePartenaireValide(valeur: string): boolean {
  const propre = valeur.trim();
  if (propre.length === 0 || propre.length > 500) return false;
  let url: URL;
  try {
    url = new URL(propre);
  } catch {
    return false;
  }
  return (
    url.protocol === "https:" &&
    !url.username &&
    !url.password &&
    Boolean(url.hostname)
  );
}

