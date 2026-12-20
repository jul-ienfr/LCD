/**
 * Pseudo-locale `en-XA` — outil de recette, jamais servie en production.
 *
 * Accentue les chaînes, les encadre et ajoute ~30 % de longueur pour révéler
 * les débordements et les textes codés en dur. Les placeholders `{…}` et les
 * branches ICU sont laissés intacts : le moteur doit pouvoir les formater.
 */
export const PSEUDO_LOCALE = "en-XA";

const ACCENTS: Record<string, string> = {
  a: "á",
  e: "é",
  i: "í",
  o: "ó",
  u: "ú",
  y: "ý",
  c: "ç",
  n: "ñ",
  s: "š",
  z: "ž",
  A: "Á",
  E: "É",
  I: "Í",
  O: "Ó",
  U: "Ú",
  Y: "Ý",
  C: "Ç",
  N: "Ñ",
  S: "Š",
  Z: "Ž",
};

export function estPseudoLocale(code: string | null | undefined): boolean {
  return code === PSEUDO_LOCALE;
}

/** Accentue le texte hors placeholders, puis l'allonge d'environ 30 %. */
export function pseudoLocaliser(texte: string): string {
  if (!texte) return texte;
  let sortie = "";
  let dansPlaceholder = 0;
  for (const caractere of texte) {
    if (caractere === "{") dansPlaceholder++;
    if (dansPlaceholder > 0) {
      sortie += caractere;
      if (caractere === "}") dansPlaceholder--;
      continue;
    }
    sortie += ACCENTS[caractere] ?? caractere;
  }
  const longueur = Math.ceil(texte.length * 0.3);
  // La rallonge est coupée en groupes : un long paragraphe pseudo-traduit doit
  // pouvoir se replier comme du texte réel, sans créer un « mot » infini qui
  // déborderait artificiellement la mise en page.
  const rallonge = ` ${"·".repeat(longueur).replace(/(·{6})(?=·)/g, "$1 ")}`;
  return `⟦${sortie}${rallonge}⟧`;
}

/** Applique la pseudo-traduction à toutes les chaînes d'un catalogue. */
export function pseudoLocaliserArbre<T>(valeur: T): T {
  if (typeof valeur === "string") {
    return pseudoLocaliser(valeur) as T;
  }
  if (Array.isArray(valeur)) {
    return valeur.map((entree) => pseudoLocaliserArbre(entree)) as T;
  }
  if (valeur && typeof valeur === "object") {
    const sortie: Record<string, unknown> = {};
    for (const [cle, entree] of Object.entries(valeur)) {
      sortie[cle] = pseudoLocaliserArbre(entree);
    }
    return sortie as T;
  }
  return valeur;
}
