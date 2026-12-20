/**
 * Mesure d'usage des langues — spec 010 (T002, T003, T110).
 *
 * Fonctions pures : elles n'agrègent que des compteurs anonymes (aucun
 * identifiant visiteur, aucune donnée personnelle). L'accès aux sources
 * (base de données, journaux HTTP) vit dans `scripts/i18n-mesurer-usage.ts`.
 */
import {
  LOCALES,
  depuisAcceptLanguage,
  normaliserCode,
  type CodeLocale,
} from "@/domain/langue";

/** Seuil de la porte de décision de la vague 4, en pourcentage des séjours. */
export const SEUIL_VAGUE4_POURCENT = 0.5;

/** Nombre minimal de fiches pour publier une nationalité sans l'identifier. */
export const SEUIL_ANONYMAT_DEFAUT = 5;

/** Code interne de la ligne qui regroupe les valeurs sous le seuil d'anonymat. */
export const CODE_AUTRES = "__autres__";

/** Libellé affiché pour les nationalités non renseignées. */
export const NATIONALITE_INCONNUE = "(non renseignée)";

/** Locales de la vague 4 (conditionnelle), lues dans le registre. */
export const LOCALES_VAGUE4: readonly CodeLocale[] = LOCALES.filter(
  (locale) => locale.vague === 4,
).map((locale) => locale.code);

/**
 * Libellés de nationalité rattachés aux pays cibles de la vague 4.
 * Liste de départ, volontairement courte : les fiches de police sont saisies
 * en texte libre (code ISO, nom français ou anglais). Toute valeur absente
 * reste comptée dans le total et dans la ligne « Autres ».
 */
export const NATIONALITES_VAGUE4: Readonly<
  Partial<Record<CodeLocale, readonly string[]>>
> = {
  hi: ["IN", "IND", "INDE", "INDIA", "BHARAT", "भारत"],
  bn: ["BD", "BGD", "BANGLADESH"],
  id: ["ID", "IDN", "INDONÉSIE", "INDONESIE", "INDONESIA"],
  ur: ["PK", "PAK", "PAKISTAN"],
};

export interface EntreeDistribution {
  readonly code: string;
  readonly nb: number;
}

export interface LigneDistribution {
  readonly code: string;
  readonly nb: number;
  /** Part en pourcentage du total, arrondie à deux décimales. */
  readonly part: number;
}

export interface ResultatAgregation {
  readonly total: number;
  readonly lignes: readonly LigneDistribution[];
  /** Valeurs regroupées sous le seuil d'anonymat (null si seuil désactivé). */
  readonly masquees: { readonly valeurs: number; readonly nb: number } | null;
}

export function arrondir2(valeur: number): number {
  return Math.round(valeur * 100) / 100;
}

export function partDe(nb: number, total: number): number {
  return total > 0 ? arrondir2((nb * 100) / total) : 0;
}

/**
 * Agrège des compteurs par code, trie par volume décroissant et calcule les
 * parts. Avec un `seuil` > 0, les codes dont le compte est strictement
 * inférieur au seuil sont regroupés dans une ligne unique `CODE_AUTRES` :
 * aucune valeur rare n'est publiée individuellement.
 */
export function agregerDistribution(
  entrees: readonly EntreeDistribution[],
  options: { seuil?: number; disponibles?: readonly string[] } = {},
): ResultatAgregation {
  const parCode = new Map<string, number>();
  for (const { code, nb } of entrees) {
    if (!code || !Number.isFinite(nb) || nb <= 0) continue;
    if (options.disponibles && !options.disponibles.includes(code)) continue;
    parCode.set(code, (parCode.get(code) ?? 0) + Math.trunc(nb));
  }
  const total = [...parCode.values()].reduce((somme, nb) => somme + nb, 0);
  const seuil = options.seuil ?? 0;
  const brutes = [...parCode.entries()]
    .map(([code, nb]) => ({ code, nb }))
    .sort((a, b) => b.nb - a.nb || a.code.localeCompare(b.code));

  const gardees: { code: string; nb: number }[] = [];
  let nbMasque = 0;
  let valeursMasquees = 0;
  for (const entree of brutes) {
    if (seuil > 0 && entree.nb < seuil) {
      nbMasque += entree.nb;
      valeursMasquees += 1;
    } else {
      gardees.push(entree);
    }
  }
  if (nbMasque > 0) gardees.push({ code: CODE_AUTRES, nb: nbMasque });

  return {
    total,
    lignes: gardees.map(({ code, nb }) => ({ code, nb, part: partDe(nb, total) })),
    masquees: seuil > 0 ? { valeurs: valeursMasquees, nb: nbMasque } : null,
  };
}

/** Convertit un résultat agrégé en table `code → part (%)`. */
export function partsParLocale(
  distribution: ResultatAgregation,
): Record<string, number> {
  const parts: Record<string, number> = {};
  for (const ligne of distribution.lignes) parts[ligne.code] = ligne.part;
  return parts;
}

/** Normalise une nationalité saisie en texte libre (casse, espaces). */
export function normaliserNationalite(valeur: string): string {
  return valeur.normalize("NFC").trim().replace(/\s+/g, " ").toUpperCase();
}

/** Codes de nationalité rattachés au pays cible d'une locale de vague 4. */
export function codesNationaliteVague4(code: string): readonly string[] {
  return (NATIONALITES_VAGUE4[code as CodeLocale] ?? []).map((libelle) =>
    normaliserNationalite(libelle),
  );
}

function compterNationalites(
  entrees: readonly EntreeDistribution[],
): Map<string, number> {
  const parNationalite = new Map<string, number>();
  for (const { code, nb } of entrees) {
    if (!Number.isFinite(nb) || nb <= 0) continue;
    const cle = normaliserNationalite(code ?? "") || NATIONALITE_INCONNUE;
    parNationalite.set(cle, (parNationalite.get(cle) ?? 0) + Math.trunc(nb));
  }
  return parNationalite;
}

/**
 * Distribution des nationalités sur fiches de police, publiée avec le seuil
 * d'anonymat : une nationalité représentée par moins de `seuil` fiches est
 * fondue dans « Autres ».
 */
export function distributionNationalites(
  entrees: readonly EntreeDistribution[],
  seuil: number = SEUIL_ANONYMAT_DEFAUT,
): ResultatAgregation {
  const parNationalite = compterNationalites(entrees);
  return agregerDistribution(
    [...parNationalite.entries()].map(([code, nb]) => ({ code, nb })),
    { seuil },
  );
}

/**
 * Part des fiches rattachées au pays cible d'une locale de vague 4. Calculée
 * sur les compteurs normalisés avant masquage : le verdict n'expose jamais
 * un code national isolé.
 */
export function partNationalitesVague4(
  entrees: readonly EntreeDistribution[],
  code: string,
): { nb: number; total: number; part: number } {
  const parNationalite = compterNationalites(entrees);
  const cibles = new Set(codesNationaliteVague4(code));
  let total = 0;
  let nb = 0;
  for (const [nationalite, compte] of parNationalite) {
    total += compte;
    if (cibles.has(nationalite)) nb += compte;
  }
  return { nb, total, part: partDe(nb, total) };
}

export type VerdictPorte = "au_dessus" | "en_dessous" | "indetermine";

export const SOURCES_VAGUE4 = [
  "reservations",
  "nationalites",
  "cookie",
  "acceptLanguage",
] as const;

export type SourceVague4 = (typeof SOURCES_VAGUE4)[number];

export type IndicateursVague4 = Readonly<
  Partial<Record<SourceVague4, Readonly<Partial<Record<string, number | null>> | undefined>>>
>;

export interface VerdictVague4 {
  readonly code: CodeLocale;
  /** Part maximale observée toutes sources confondues, en pourcentage. */
  readonly partMax: number | null;
  readonly source: SourceVague4 | null;
  readonly verdict: VerdictPorte;
}

export function verdictPorteVague4(
  part: number | null | undefined,
  seuil: number = SEUIL_VAGUE4_POURCENT,
): VerdictPorte {
  if (part === null || part === undefined || !Number.isFinite(part)) {
    return "indetermine";
  }
  return part >= seuil ? "au_dessus" : "en_dessous";
}

/**
 * Porte de décision de la vague 4 : une locale est au-dessus du seuil si au
 * moins une des sources de données voyageurs dépasse 0,5 % des séjours. Sans
 * aucune donnée, le verdict reste « indéterminé » (jamais un faux « zéro »).
 */
export function evaluerPorteVague4(
  indicateurs: IndicateursVague4,
  seuil: number = SEUIL_VAGUE4_POURCENT,
): readonly VerdictVague4[] {
  return LOCALES_VAGUE4.map((code) => {
    let partMax: number | null = null;
    let source: SourceVague4 | null = null;
    for (const cle of SOURCES_VAGUE4) {
      const valeur = indicateurs[cle]?.[code];
      if (typeof valeur !== "number" || !Number.isFinite(valeur)) continue;
      if (partMax === null || valeur > partMax) {
        partMax = valeur;
        source = cle;
      }
    }
    return { code, partMax, source, verdict: verdictPorteVague4(partMax, seuil) };
  });
}

export interface SignauxRequete {
  readonly chemin: string;
  /** Valeur brute du paramètre `?lang=`, si présent. */
  readonly parametreLangue: string | null;
  /** En-tête `Accept-Language` brut, si présent. */
  readonly acceptLanguage: string | null;
  /** Valeur brute du cookie `lcd_langue`, si présent. */
  readonly cookieLangue: string | null;
  readonly statut: number | null;
  /** Horodatage en millisecondes depuis l'époque UNIX, si lisible. */
  readonly horodatage: number | null;
}

const MOIS_JOURNAL: Readonly<Record<string, number>> = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};

function valeurEntete(entetes: unknown, nom: string): string | null {
  if (!entetes || typeof entetes !== "object" || Array.isArray(entetes)) {
    return null;
  }
  const cible = nom.toLowerCase();
  const separateur = cible === "cookie" ? "; " : ", ";
  for (const [cle, valeur] of Object.entries(entetes as Record<string, unknown>)) {
    if (cle.toLowerCase() !== cible) continue;
    if (typeof valeur === "string") return valeur;
    if (Array.isArray(valeur)) {
      const morceaux = valeur.filter((v): v is string => typeof v === "string");
      if (morceaux.length > 0) return morceaux.join(separateur);
    }
  }
  return null;
}

function lireCookieLangue(entete: string | null): string | null {
  if (!entete) return null;
  for (const morceau of entete.split(";")) {
    const parties = morceau.trim().split("=");
    const nom = parties[0]?.trim() ?? "";
    if (nom !== "lcd_langue") continue;
    const brut = parties.slice(1).join("=").trim();
    if (!brut) return null;
    try {
      return decodeURIComponent(brut);
    } catch {
      return brut;
    }
  }
  return null;
}

function lireHorodatageCombinee(texte: string): number | null {
  const m = /\[(\d{2})\/([A-Za-z]{3})\/(\d{4}):(\d{2}):(\d{2}):(\d{2}) ([+-])(\d{2})(\d{2})\]/.exec(
    texte,
  );
  if (!m) return null;
  const [, jour, moisBrut, annee, heures, minutes, secondes, signe, decalH, decalM] = m;
  const mois = MOIS_JOURNAL[(moisBrut ?? "").toLowerCase()];
  if (mois === undefined) return null;
  const decalageMinutes =
    (signe === "-" ? -1 : 1) * (Number(decalH) * 60 + Number(decalM));
  const utc =
    Date.UTC(
      Number(annee),
      mois,
      Number(jour),
      Number(heures),
      Number(minutes),
      Number(secondes),
    ) -
    decalageMinutes * 60_000;
  return Number.isFinite(utc) ? utc : null;
}

function analyserUri(uri: string): { chemin: string; parametreLangue: string | null } | null {
  try {
    const url = new URL(uri, "http://locale.invalid");
    return { chemin: url.pathname, parametreLangue: url.searchParams.get("lang") };
  } catch {
    return null;
  }
}

/**
 * Lit une ligne de journal d'accès : JSON minimal de type Caddy
 * (`request.uri`, `request.headers`, `ts`, `status`) ou format combiné
 * Apache/nginx (`"GET /page?lang=de HTTP/2.0" 200`). Retourne null si la
 * ligne n'est pas reconnue. Aucun champ hors signaux de langue n'est extrait.
 */
export function extraireRequeteJournal(ligne: string): SignauxRequete | null {
  const texte = ligne.trim();
  if (!texte) return null;

  if (texte.startsWith("{")) {
    let objet: unknown;
    try {
      objet = JSON.parse(texte);
    } catch {
      return null;
    }
    if (!objet || typeof objet !== "object") return null;
    const requete = (objet as { request?: unknown }).request;
    if (!requete || typeof requete !== "object") return null;
    const r = requete as { uri?: unknown; headers?: unknown };
    if (typeof r.uri !== "string" || !r.uri) return null;
    const cible = analyserUri(r.uri);
    if (!cible) return null;
    const ts = (objet as { ts?: unknown }).ts;
    const statut = (objet as { status?: unknown }).status;
    return {
      chemin: cible.chemin,
      parametreLangue: cible.parametreLangue,
      acceptLanguage: valeurEntete(r.headers, "accept-language"),
      cookieLangue: lireCookieLangue(valeurEntete(r.headers, "cookie")),
      statut: typeof statut === "number" && Number.isFinite(statut) ? statut : null,
      horodatage:
        typeof ts === "number" && Number.isFinite(ts) ? Math.round(ts * 1000) : null,
    };
  }

  const correspondance = /"([A-Z]+)\s+(\S+)\s+HTTP\/[0-9.]+"\s+(\d{3})/.exec(texte);
  if (!correspondance) return null;
  const uri = correspondance[2];
  if (!uri) return null;
  const cible = analyserUri(uri);
  if (!cible) return null;
  const statut = Number(correspondance[3]);
  return {
    chemin: cible.chemin,
    parametreLangue: cible.parametreLangue,
    acceptLanguage: null,
    cookieLangue: null,
    statut: Number.isFinite(statut) ? statut : null,
    horodatage: lireHorodatageCombinee(texte),
  };
}

const PREFIXES_HORS_MESURE = ["/_app/", "/api/", "/.well-known/", "/icons/"];
const FICHIERS_HORS_MESURE = new Set([
  "/favicon.ico",
  "/robots.txt",
  "/sitemap.xml",
  "/manifest.webmanifest",
  "/sw.js",
]);

/**
 * Vrai pour une requête de page (HTML) : exclut les API, les ressources
 * préfixées et tout chemin dont le dernier segment porte une extension.
 */
export function estRequetePage(chemin: string): boolean {
  if (!chemin) return false;
  if (chemin === "/") return true;
  if (PREFIXES_HORS_MESURE.some((prefixe) => chemin.startsWith(prefixe))) {
    return false;
  }
  if (FICHIERS_HORS_MESURE.has(chemin)) return false;
  const dernier = chemin.split("/").pop() ?? "";
  return !dernier.includes(".");
}

export interface OptionsJournal {
  /** Borne basse incluse, en millisecondes UNIX. */
  readonly depuis?: number;
  /** Borne haute incluse, en millisecondes UNIX. */
  readonly jusqua?: number;
  /** Locales acceptées (défaut : les 18 du registre). */
  readonly disponibles?: readonly string[];
}

export interface ResultatJournal {
  /** Lignes reconnues (JSON ou format combiné), avant filtrage. */
  readonly lignesLues: number;
  /** Requêtes de page retenues (2xx/3xx, chemin de page, dans la période). */
  readonly requetes: number;
  /** Lignes rejetées : illisibles, hors période, hors page ou statut exclu. */
  readonly ignorees: number;
  readonly parametre: ResultatAgregation;
  readonly cookie: ResultatAgregation;
  readonly acceptLanguage: ResultatAgregation;
}

/**
 * Agrège des lignes de journal en trois distributions indépendantes :
 * `?lang=`, cookie `lcd_langue` et `Accept-Language` résolu vers la meilleure
 * locale servie. Aucun compteur par visiteur n'est conservé.
 */
export function agregerJournal(
  lignes: Iterable<string>,
  options: OptionsJournal = {},
): ResultatJournal {
  const disponibles = options.disponibles ?? LOCALES.map((locale) => locale.code);
  const filtrePeriode = options.depuis !== undefined || options.jusqua !== undefined;
  const compteurs: Record<
    "parametre" | "cookie" | "acceptLanguage",
    Map<string, number>
  > = {
    parametre: new Map(),
    cookie: new Map(),
    acceptLanguage: new Map(),
  };
  const ajouter = (table: Map<string, number>, code: string) => {
    table.set(code, (table.get(code) ?? 0) + 1);
  };

  let lignesLues = 0;
  let requetes = 0;
  let ignorees = 0;

  for (const ligne of lignes) {
    if (!ligne.trim()) continue;
    const signaux = extraireRequeteJournal(ligne);
    if (!signaux) {
      ignorees += 1;
      continue;
    }
    lignesLues += 1;
    if (filtrePeriode) {
      if (signaux.horodatage === null) {
        ignorees += 1;
        continue;
      }
      if (options.depuis !== undefined && signaux.horodatage < options.depuis) {
        ignorees += 1;
        continue;
      }
      if (options.jusqua !== undefined && signaux.horodatage > options.jusqua) {
        ignorees += 1;
        continue;
      }
    }
    if (!estRequetePage(signaux.chemin)) {
      ignorees += 1;
      continue;
    }
    if (signaux.statut !== null && (signaux.statut < 200 || signaux.statut >= 400)) {
      ignorees += 1;
      continue;
    }
    requetes += 1;

    const parametre = normaliserCode(signaux.parametreLangue);
    if (parametre && disponibles.includes(parametre)) {
      ajouter(compteurs.parametre, parametre);
    }
    const cookie = normaliserCode(signaux.cookieLangue);
    if (cookie && disponibles.includes(cookie)) {
      ajouter(compteurs.cookie, cookie);
    }
    const accepte = depuisAcceptLanguage(signaux.acceptLanguage, disponibles);
    if (accepte) ajouter(compteurs.acceptLanguage, accepte);
  }

  const versDistribution = (table: Map<string, number>): ResultatAgregation =>
    agregerDistribution([...table.entries()].map(([code, nb]) => ({ code, nb })));

  return {
    lignesLues,
    requetes,
    ignorees,
    parametre: versDistribution(compteurs.parametre),
    cookie: versDistribution(compteurs.cookie),
    acceptLanguage: versDistribution(compteurs.acceptLanguage),
  };
}
