/**
 * Conformité publique des meublés de tourisme (spec 009, US11 / T202, T205).
 *
 * FR-083 : la page publique liste les obligations couvertes, avec leur preuve.
 * FR-086 : aucune affirmation de conformité sans source datée. Une obligation
 * dont la source manque, dont l'URL n'est pas sûre ou dont la revue est échue
 * n'est jamais affichée — le filtre est volontairement strict et testé.
 *
 * Les sources pointent vers des pages officielles françaises. `majLe` reprend
 * la date de dernière vérification annoncée par l'éditeur ; `revueLe` est la
 * date à laquelle LCD a relu la page ; `reviserAvant` borne la validité de
 * cette revue (un an), au-delà la règle disparaît jusqu'à nouvelle relecture.
 */

export type CodeObligationConformite =
  | "enregistrement"
  | "dpe-ges"
  | "copro"
  | "taxe"
  | "police";

export interface SourceConformite {
  /** Éditeur de la source (administration, opérateur public). */
  organisme: string;
  /** Intitulé de la page source. */
  libelle: string;
  /** URL HTTPS de la page officielle. */
  url: string;
  /** Date de dernière vérification annoncée par l'éditeur (AAAA-MM-JJ). */
  majLe: string;
  /** Date de relecture par LCD (AAAA-MM-JJ). */
  revueLe: string;
  /** Après cette date, la source doit être relue avant tout affichage. */
  reviserAvant: string;
}

export interface ObligationConformite {
  code: CodeObligationConformite;
  titre: string;
  /** Ce que la règle impose, en une phrase. */
  resume: string;
  /** Public concerné / portée de la règle. */
  portee: string;
  /** Source datée ; absente = obligation non publiable. */
  source?: SourceConformite;
}

const REVUE_LE = "2026-12-06";
const REVISER_AVANT = "2027-12-06";

/**
 * Obligations couvertes par la page publique. Les cinq codes coïncident avec
 * le tableau hôte (`/hote/conformite`) pour que la preuve soit la même des
 * deux côtés.
 */
export const OBLIGATIONS_CONFORMITE: readonly ObligationConformite[] = [
  {
    code: "enregistrement",
    titre: "Numéro d'enregistrement en mairie",
    resume:
      "Dans les communes qui l'exigent, le meublé de tourisme doit être déclaré en mairie, et son numéro d'enregistrement doit figurer dans toutes les annonces de location.",
    portee: "Résidence secondaire mise en location, communes concernées",
    source: {
      organisme: "Service-Public.fr",
      libelle: "Déclaration en mairie des meublés de tourisme (Cerfa 14004)",
      url: "https://www.service-public.gouv.fr/particuliers/vosdroits/R14321",
      majLe: "2026-05-21",
      revueLe: REVUE_LE,
      reviserAvant: REVISER_AVANT,
    },
  },
  {
    code: "dpe-ges",
    titre: "Diagnostic de performance énergétique (DPE) et GES",
    resume:
      "Le diagnostic de performance énergétique et l'étiquette GES doivent être établis par un diagnostiqueur certifié et annexés au contrat de location.",
    portee: "Tout logement proposé à la location",
    source: {
      organisme: "Service-Public.fr",
      libelle: "Diagnostic immobilier : diagnostic de performance énergétique (DPE)",
      url: "https://www.service-public.gouv.fr/particuliers/vosdroits/F16096",
      majLe: "2026-01-01",
      revueLe: REVUE_LE,
      reviserAvant: REVISER_AVANT,
    },
  },
  {
    code: "copro",
    titre: "Règlement de copropriété et changement d'usage",
    resume:
      "Le règlement de copropriété peut interdire les meublés de tourisme ; dans les communes concernées, un changement d'usage peut aussi être nécessaire avant la mise en location.",
    portee: "Logement en copropriété, communes concernées",
    source: {
      organisme: "Service-Public.fr",
      libelle:
        "Faire de sa résidence principale une location de vacances (meublé de tourisme)",
      url: "https://www.service-public.gouv.fr/particuliers/vosdroits/F33175",
      majLe: "2026-05-21",
      revueLe: REVUE_LE,
      reviserAvant: REVISER_AVANT,
    },
  },
  {
    code: "taxe",
    titre: "Taxe de séjour",
    resume:
      "Le loueur collecte la taxe de séjour pour le compte de la commune, la déclare et la reverse selon les modalités fixées par la collectivité.",
    portee: "Hébergement touristique, communes ayant instauré la taxe",
    source: {
      organisme: "Service-Public Entreprendre",
      libelle: "Taxe de séjour sur les hébergements touristiques",
      url: "https://entreprendre.service-public.gouv.fr/vosdroits/F743",
      majLe: "2026-01-01",
      revueLe: REVUE_LE,
      reviserAvant: REVISER_AVANT,
    },
  },
  {
    code: "police",
    titre: "Fiche individuelle de police des voyageurs étrangers",
    resume:
      "Les hébergements touristiques font remplir et conservent la fiche individuelle de police des voyageurs étrangers, dans les conditions prévues par la réglementation.",
    portee: "Hébergement touristique, voyageurs étrangers",
    source: {
      organisme: "Service-Public.fr",
      libelle:
        "Qui doit faire remplir une fiche individuelle de police à un touriste étranger ?",
      url: "https://www.service-public.gouv.fr/particuliers/vosdroits/F33458",
      majLe: "2025-01-22",
      revueLe: REVUE_LE,
      reviserAvant: REVISER_AVANT,
    },
  },
];

const DATE_ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Vrai si la chaîne est une date calendaire réelle au format AAAA-MM-JJ. */
export function dateIsoValide(valeur: unknown): valeur is string {
  if (typeof valeur !== "string" || !DATE_ISO.test(valeur)) return false;
  const date = new Date(`${valeur}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return false;
  // Un 29 février hors année bissextile roule au 1er mars : le retour au
  // format ISO doit redonner exactement la saisie.
  return date.toISOString().slice(0, 10) === valeur;
}

/** Une source est publiable si elle est complète, sûre et encore à jour. */
export function sourcePubliable(
  source: SourceConformite | undefined,
  aujourdhui: string,
): source is SourceConformite {
  if (!source) return false;
  if (!dateIsoValide(aujourdhui)) return false;
  if (!source.organisme.trim() || !source.libelle.trim()) return false;
  if (!source.url.startsWith("https://")) return false;
  if (
    !dateIsoValide(source.majLe) ||
    !dateIsoValide(source.revueLe) ||
    !dateIsoValide(source.reviserAvant)
  ) {
    return false;
  }
  // La revue doit être postérieure à la dernière mise à jour de l'éditeur, et
  // la date de revue ne peut pas être dans le futur par rapport à aujourd'hui.
  if (source.majLe > source.revueLe || source.revueLe > aujourdhui) return false;
  return source.reviserAvant >= aujourdhui;
}

/**
 * Ne rend que les obligations dont la source datée reste publiable. Une liste
 * vide est un résultat honnête : la page doit le dire, pas inventer.
 */
export function obligationsAffichables(
  obligations: readonly ObligationConformite[],
  aujourdhui: string,
): ObligationConformite[] {
  return obligations.filter((obligation) =>
    sourcePubliable(obligation.source, aujourdhui),
  );
}

/** Source d'une obligation par code, pour lier le tableau hôte à la preuve. */
export function sourcesParCode(
  obligations: readonly ObligationConformite[] = OBLIGATIONS_CONFORMITE,
): Map<CodeObligationConformite, SourceConformite> {
  const sources = new Map<CodeObligationConformite, SourceConformite>();
  for (const obligation of obligations) {
    if (obligation.source) sources.set(obligation.code, obligation.source);
  }
  return sources;
}
