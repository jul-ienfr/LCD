/**
 * Domaine du Wi-Fi invité (box opérateur, location courte durée).
 *
 * Domaine pur : aucune dépendance SvelteKit, Drizzle ou HTTP. Il décide
 * seulement ce qu'est une clé valide, combien de temps elle vit à partir de la
 * fin de séjour, et si une clé existante suffit encore.
 */
import { ErreurMetier } from "@/domain/erreurs";

/** Longueur minimale d'une clé WPA2 (8), plafonnée à 63 par la norme. */
export const CLE_MIN = 8;
export const CLE_MAX = 63;
/** Marge après le départ : la clé reste valable le temps du ménage. */
export const MARGE_MENAGE_HEURES = 4;
/** Garde-fou : une clé ne vit jamais plus de 90 jours. */
export const DUREE_MAX_HEURES = 90 * 24;

const CARACTERES_CLE =
  "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

/**
 * Génère une clé aléatoire sans caractères ambigus (pas de O/0, I/l/1), assez
 * longue pour être solide et assez courte pour être recopiée à la main.
 */
export function genererCleInvite(
  longueur = 12,
  aleatoire: (max: number) => number = (max) => {
    const octet = new Uint8Array(1);
    crypto.getRandomValues(octet);
    return octet[0]! % max;
  },
): string {
  if (longueur < CLE_MIN || longueur > CLE_MAX) {
    throw new ErreurMetier(
      "WIFI_INVITE_INVALIDE",
      `Longueur de clé invalide : ${longueur} (attendu ${CLE_MIN}-${CLE_MAX}).`,
    );
  }
  let cle = "";
  for (let i = 0; i < longueur; i++) {
    cle += CARACTERES_CLE[aleatoire(CARACTERES_CLE.length)];
  }
  return cle;
}

/** Vrai si la clé respecte la longueur WPA2 attendue par les box. */
export function cleValide(cle: string): boolean {
  return cle.length >= CLE_MIN && cle.length <= CLE_MAX;
}

/**
 * Durée de validité d'une clé à partir d'une date de départ (AAA-MM-JJ).
 * Rend la clé valable jusqu'au lendemain du départ, plus la marge ménage,
 * bornée par le garde-fou. Une date invalide lève une `ErreurMetier`.
 */
export function dureeCleHeures(input: {
  depart: string;
  margeHeures?: number;
  maximumHeures?: number;
  /** Horloge injectable (tests) ; défaut `Date.now()`. */
  maintenantMs?: number;
}): number {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(input.depart)) {
    throw new ErreurMetier(
      "DATE_INVALIDE",
      `Date de départ invalide : ${input.depart}.`,
    );
  }
  const fin = Date.parse(`${input.depart}T12:00:00.000Z`);
  if (Number.isNaN(fin)) {
    throw new ErreurMetier(
      "DATE_INVALIDE",
      `Date de départ invalide : ${input.depart}.`,
    );
  }
  const maintenant = input.maintenantMs ?? Date.now();
  const marge = input.margeHeures ?? MARGE_MENAGE_HEURES;
  const maximum = input.maximumHeures ?? DUREE_MAX_HEURES;
  const heures = Math.ceil((fin - maintenant) / 3_600_000) + marge;
  return Math.min(Math.max(heures, 1), maximum);
}

/** Une clé encore valable pour la prochaine arrivée, sans rotation inutile. */
export function cleEncoreValable(input: {
  expireLe: string | null;
  maintenant?: Date;
}): boolean {
  if (!input.expireLe) return false;
  const expiration = Date.parse(input.expireLe);
  if (Number.isNaN(expiration)) return false;
  return expiration > (input.maintenant ?? new Date()).getTime();
}

/** Référence stable et rejouable d'une rotation (idempotence projet règle 7). */
export function refRotationWifi(logementId: string, depart: string): string {
  return `wifi:${logementId}:${depart}`;
}

/** Échappe une valeur au format WIFI: (spec : \\ ; , : préfixés de \\). */
export function echapperWifi(valeur: string): string {
  return valeur.replace(/([\\;,:"])/gu, "\\$1");
}

/** QR au format `WIFI:T:WPA;S:…;P:…;;` — guide voyageur et affichage salon. */
export function qrWifi(ssid: string, cle: string): string {
  return `WIFI:T:WPA;S:${echapperWifi(ssid)};P:${echapperWifi(cle)};;`;
}

/** Longueur maximale d'un SSID (32 octets en 802.11). */
export const SSID_MAX = 32;

/** Vrai si le SSID principal est exploitable (non vide, 32 caractères max). */
export function ssidPrincipalValide(ssid: string): boolean {
  const valeur = ssid.trim();
  return valeur.length > 0 && valeur.length <= SSID_MAX;
}

/**
 * Mot de passe d'administration par défaut d'une Livebox : les 8 premiers
 * caractères de la clé Wi-Fi imprimée sur l'étiquette. Refuse une clé trop
 * courte (le mot de passe serait incomplet).
 */
export function motDePasseAdminParDefaut(cleWifi: string): string {
  if (cleWifi.length < 8) {
    throw new ErreurMetier(
      "WIFI_INVITE_INVALIDE",
      "Clé Wi-Fi trop courte pour dériver le mot de passe administrateur.",
    );
  }
  return cleWifi.slice(0, 8);
}
