/**
 * Fraîcheur d'un état HA (spec 008, T028 / FR-019).
 *
 * Une valeur affichée sans son âge est un mensonge par omission : le logement
 * se pilote aussi depuis la box, donc « 21 °C » peut dater de dix minutes.
 *
 * Deux seuils, et une raison pour chacun :
 *
 *  - `FRAIS` (30 s) : c'est la cadence de poussée attendue. En dessous, on
 *    affiche la valeur sans réserve.
 *  - `PERIME` (5 min) : au-delà, on cesse d'affirmer. On montre le dernier état
 *    connu, marqué, plutôt que « indisponible » — l'information reste utile.
 *
 * Ce module ne décide jamais de la fenêtre d'accès : elle se recalcule depuis
 * la réservation, jamais depuis un état. Mélanger les deux ferait dépendre un
 * droit d'un message arrivé en retard.
 */

export const FRAIS_S = 30;
export const PERIME_S = 300;

export type Fraicheur = "frais" | "recent" | "perime";

export interface EtatAffiche {
  valeur: unknown;
  /** Âge en secondes, plafonné à 0 pour une horloge en avance. */
  ageS: number;
  fraicheur: Fraicheur;
  /**
   * Vrai quand l'état ne doit plus être présenté comme actuel. L'écran garde
   * la valeur mais l'annote (« il y a 8 min »).
   */
  periem: boolean;
}

/** Âge d'un état, en secondes, jamais négatif. */
export function ageSecondes(constateLe: string, maintenant: string): number {
  const constate = Date.parse(constateLe);
  const actuel = Date.parse(maintenant);
  if (Number.isNaN(constate) || Number.isNaN(actuel)) return 0;
  // Une horloge de box en avance ne doit pas produire d'âge négatif : « -3 s »
  // serait incompréhensible, et le pire cas est de le dire frais.
  return Math.max(0, Math.round((actuel - constate) / 1000));
}

export function fraicheurDe(ageS: number): Fraicheur {
  if (ageS <= FRAIS_S) return "frais";
  if (ageS <= PERIME_S) return "recent";
  return "perime";
}

/**
 * Prépare un état pour l'affichage.
 *
 * `constateLe` à `null` (aucun état reçu) rend un état sans valeur : l'écran
 * doit écrire « jamais reçu », pas « 0 » ni « null ».
 */
export function etatAffichable(input: {
  valeur: unknown;
  constateLe: string | null;
  maintenant: string;
}): EtatAffiche | null {
  if (!input.constateLe) return null;
  const ageS = ageSecondes(input.constateLe, input.maintenant);
  const fraicheur = fraicheurDe(ageS);
  return {
    valeur: input.valeur,
    ageS,
    fraicheur,
    periem: fraicheur === "perime",
  };
}

/**
 * Cette poussée est-elle plus récente que ce qu'on a déjà ?
 *
 * Un webhook peut arriver dans le désordre (réseau, réessai). Écraser un état
 * constaté à 12 h 05 par un état constaté à 12 h 03 ferait **reculer**
 * l'affichage — l'utilisateur verrait une clim à 22 °C après l'avoir mise à
 * 24. On garde donc le plus récent des deux.
 */
export function doitRemplacer(
  constateLeExistant: string | null,
  constateLeNouveau: string,
): boolean {
  if (!constateLeExistant) return true;
  const existant = Date.parse(constateLeExistant);
  const nouveau = Date.parse(constateLeNouveau);
  if (Number.isNaN(nouveau)) return false;
  if (Number.isNaN(existant)) return true;
  return nouveau >= existant;
}
