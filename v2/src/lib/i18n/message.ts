/**
 * Formatage des messages — sous-ensemble ICU, sans dépendance runtime.
 *
 * Syntaxe supportée :
 *   {nom}                              interpolation simple
 *   {nom, number}                      nombre localisé
 *   {nom, number, percent}             pourcentage localisé
 *   {nom, number, euro}                montant en euros
 *   {nom, date}                        date localisée (style medium)
 *   {nom, date, short|long}            date localisée
 *   {nom, plural, one {…} other {…}}   pluriel via Intl.PluralRules
 *   {nom, select, a {…} other {…}}     sélection
 *
 * Les branches peuvent contenir d'autres placeholders (récursion). `#` dans
 * une branche de pluriel est remplacé par le nombre formaté.
 *
 * Échappement : `'{'`, `'}'` et `''` produisent respectivement `{`, `}` et `'`.
 */

export type ValeurMessage = string | number | Date | null;

const CACHE_PLURIEL = new Map<string, Intl.PluralRules>();
const CACHE_NOMBRE = new Map<string, Intl.NumberFormat>();
const CACHE_DATE = new Map<string, Intl.DateTimeFormat>();

function pluriel(locale: string): Intl.PluralRules {
  let instance = CACHE_PLURIEL.get(locale);
  if (!instance) {
    instance = new Intl.PluralRules(locale);
    CACHE_PLURIEL.set(locale, instance);
  }
  return instance;
}

function nombre(n: number, locale: string, options?: Intl.NumberFormatOptions): string {
  const cle = `${locale}|${JSON.stringify(options ?? {})}`;
  let instance = CACHE_NOMBRE.get(cle);
  if (!instance) {
    instance = new Intl.NumberFormat(locale, options);
    CACHE_NOMBRE.set(cle, instance);
  }
  return instance.format(n);
}

function date(
  valeur: Exclude<ValeurMessage, null>,
  locale: string,
  style?: string,
): string {
  const d =
    valeur instanceof Date
      ? valeur
      : typeof valeur === "number"
        ? new Date(valeur)
        : new Date(valeur);
  if (Number.isNaN(d.getTime())) return String(valeur);
  const options: Intl.DateTimeFormatOptions =
    style === "short"
      ? { dateStyle: "short" }
      : style === "long"
        ? { dateStyle: "long" }
        : { dateStyle: "medium" };
  const cle = `${locale}|${JSON.stringify(options)}`;
  let instance = CACHE_DATE.get(cle);
  if (!instance) {
    instance = new Intl.DateTimeFormat(locale, options);
    CACHE_DATE.set(cle, instance);
  }
  return instance.format(d);
}

/** Index de la parenthèse fermante correspondant à `ouvert`. */
function fermant(message: string, ouvert: number): number {
  let profondeur = 0;
  for (let i = ouvert; i < message.length; i++) {
    const c = message[i];
    if (c === "'" && message[i + 1] === "'") {
      i++;
      continue;
    }
    if (c === "'" && (message[i + 1] === "{" || message[i + 1] === "}")) {
      i++;
      continue;
    }
    if (c === "{") profondeur++;
    else if (c === "}") {
      profondeur--;
      if (profondeur === 0) return i;
    }
  }
  return -1;
}

/** Découpe `one {…} other {…}` en branches sélecteur → message. */
function branches(contenu: string): Map<string, string> {
  const resultat = new Map<string, string>();
  let i = 0;
  while (i < contenu.length) {
    while (i < contenu.length && /\s/.test(contenu.charAt(i))) i++;
    const debutSelecteur = i;
    while (i < contenu.length && !/[\s{]/.test(contenu.charAt(i))) i++;
    const selecteur = contenu.slice(debutSelecteur, i);
    while (i < contenu.length && /\s/.test(contenu.charAt(i))) i++;
    if (!selecteur || contenu.charAt(i) !== "{") {
      // Branche illisible : on abandonne le reste.
      break;
    }
    const fin = fermant(contenu, i);
    if (fin === -1) break;
    resultat.set(selecteur, contenu.slice(i + 1, fin));
    i = fin + 1;
  }
  return resultat;
}

function valeurDe(
  valeurs: Record<string, ValeurMessage | undefined>,
  nom: string,
): Exclude<ValeurMessage, null> | undefined {
  const v = valeurs[nom];
  // `null` vaut « valeur absente » : le placeholder reste vide, jamais le
  // texte « null » à l'écran.
  if (v === null) return "";
  if (typeof v === "string") {
    // Une chaîne numérique reste une chaîne pour l'interpolation simple, mais
    // sert de nombre pour plural/number.
    return v;
  }
  return v;
}

function rendre(
  message: string,
  valeurs: Record<string, ValeurMessage | undefined>,
  locale: string,
): string {
  let sortie = "";
  let i = 0;
  while (i < message.length) {
    const c = message[i];

    if (c === "'") {
      const suivant = message[i + 1];
      if (suivant === "'") {
        sortie += "'";
        i += 2;
        continue;
      }
      if (suivant === "{" || suivant === "}") {
        sortie += suivant;
        i += 2;
        continue;
      }
      sortie += c;
      i++;
      continue;
    }

    if (c !== "{") {
      sortie += c;
      i++;
      continue;
    }

    const fin = fermant(message, i);
    if (fin === -1) {
      sortie += message.slice(i);
      break;
    }

    const contenu = message.slice(i + 1, fin).trim();
    const virgule = contenu.indexOf(",");

    if (virgule === -1) {
      const valeur = valeurDe(valeurs, contenu);
      sortie += valeur === undefined ? `{${contenu}}` : String(valeur);
    } else {
      const nom = contenu.slice(0, virgule).trim();
      const reste = contenu.slice(virgule + 1).trim();
      const prochaineVirgule = reste.indexOf(",");
      const type = (prochaineVirgule === -1 ? reste : reste.slice(0, prochaineVirgule))
        .trim()
        .toLowerCase();
      const options = prochaineVirgule === -1 ? "" : reste.slice(prochaineVirgule + 1).trim();
      const brut = valeurDe(valeurs, nom);

      if (type === "plural") {
        const n = typeof brut === "number" ? brut : Number(brut ?? 0);
        const map = branches(options);
        const categorie = pluriel(locale).select(Number.isFinite(n) ? n : 0);
        const choix = map.get(categorie) ?? map.get("other") ?? "";
        sortie += rendre(choix.replace(/#/g, nombre(Number.isFinite(n) ? n : 0, locale)), valeurs, locale);
      } else if (type === "select") {
        const map = branches(options);
        const choix = map.get(String(brut ?? "")) ?? map.get("other") ?? "";
        sortie += rendre(choix, valeurs, locale);
      } else if (type === "number") {
        const n = typeof brut === "number" ? brut : Number(brut ?? 0);
        const nombreFormate = !Number.isFinite(n)
          ? String(brut ?? "")
          : options === "percent"
            ? nombre(n, locale, { style: "percent" })
            : options === "euro"
              ? nombre(n, locale, { style: "currency", currency: "EUR" })
              : nombre(n, locale);
        sortie += nombreFormate;
      } else if (type === "date") {
        sortie += brut === undefined ? `{${nom}}` : date(brut, locale, options);
      } else {
        const valeur = valeurDe(valeurs, nom);
        sortie += valeur === undefined ? `{${contenu}}` : String(valeur);
      }
    }

    i = fin + 1;
  }
  return sortie;
}

/** Formate un message ICU réduit avec les valeurs fournies. */
export function formaterMessage(
  message: string,
  valeurs: Record<string, ValeurMessage | undefined> = {},
  locale = "fr-FR",
): string {
  if (!message.includes("{")) return message;
  return rendre(message, valeurs, locale);
}

/**
 * Applique `formaterMessage` sur toutes les chaînes d'un objet (section de
 * catalogue), avec les mêmes valeurs. Utile pour les blocs statiques.
 */
export function formaterArbre<T>(valeur: T, valeurs: Record<string, ValeurMessage | undefined>, locale: string): T {
  if (typeof valeur === "string") {
    return formaterMessage(valeur, valeurs, locale) as T;
  }
  if (Array.isArray(valeur)) {
    return valeur.map((v) => formaterArbre(v, valeurs, locale)) as T;
  }
  if (valeur && typeof valeur === "object") {
    const sortie: Record<string, unknown> = {};
    for (const [cle, v] of Object.entries(valeur)) {
      sortie[cle] = formaterArbre(v, valeurs, locale);
    }
    return sortie as T;
  }
  return valeur;
}
