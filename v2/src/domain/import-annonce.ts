/**
 * Import d'annonce (spec 009, US3) — domaine pur.
 *
 * Règle de départ : aucun contournement. Les plateformes dont les CGU
 * interdisent l'extraction (Airbnb, Booking, Abritel…) ne sont jamais lues
 * automatiquement. L'hôte colle le texte de son annonce ; LCD en extrait un
 * brouillon, liste ce qui manque, et ne devine rien.
 */

export type SourceAnnonce = "airbnb" | "booking" | "abritel" | "site" | "autre";

export interface BrouillonAnnonce {
  source: SourceAnnonce;
  urlSource: string | null;
  titre: string | null;
  description: string | null;
  adresse: string | null;
  equipements: string[];
  /** URLs observées. Elles ne sont jamais recopiées à chaud dans le site. */
  photos: string[];
  champsManquants: string[];
}

const DOMAINES_OTA = [
  "airbnb.",
  "booking.com",
  "abritel.",
  "vrbo.com",
  "expedia.",
  "hotels.com",
  "tripadvisor.",
] as const;

const EQUIPEMENTS: Array<[RegExp, string]> = [
  [/wi-?fi|internet/i, "wifi"],
  [/parking|garage|stationnement/i, "parking"],
  [/piscine/i, "piscine"],
  [/climatisation|clim\b/i, "climatisation"],
  [/lave-linge|machine à laver/i, "lave-linge"],
  [/lave-vaisselle/i, "lave-vaisselle"],
  [/cuisine équipée|cuisine/i, "cuisine"],
  [/télévision|\btv\b/i, "télévision"],
  [/jardin/i, "jardin"],
  [/terrasse|balcon/i, "terrasse"],
  [/barbecue|\bbbq\b/i, "barbecue"],
  [/ascenseur/i, "ascenseur"],
  [/cheminée/i, "cheminée"],
  [/animaux/i, "animaux acceptés"],
];

function hote(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return "";
  }
}

/** Source probable d'une annonce, d'après son lien. */
export function detecterSource(url: string | null | undefined): SourceAnnonce {
  if (!url) return "autre";
  const domaine = hote(url);
  if (!domaine) return "autre";
  if (domaine.includes("airbnb.")) return "airbnb";
  if (domaine.includes("booking.com")) return "booking";
  if (domaine.includes("abritel.") || domaine.includes("vrbo.")) return "abritel";
  return "site";
}

/** Un lien http(s) peut-il être lu sans contourner des CGU ? */
export function domaineImportable(url: string): boolean {
  let analyse: URL;
  try {
    analyse = new URL(url);
  } catch {
    return false;
  }
  if (analyse.protocol !== "http:" && analyse.protocol !== "https:") {
    return false;
  }
  const domaine = analyse.hostname.toLowerCase();
  return !DOMAINES_OTA.some((ota) => domaine.includes(ota));
}

function decoderEntites(texte: string): string {
  return texte
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, code: string) =>
      String.fromCodePoint(Number(code)),
    );
}

function htmlVersTexte(html: string): string {
  const sansScript = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ");
  const avecSauts = sansScript
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6])>/gi, "\n");
  return decoderEntites(avecSauts.replace(/<[^>]+>/g, " "));
}

function lignesUtiles(texte: string): string[] {
  return texte
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((ligne) => ligne.replace(/[ \t]+/g, " ").trim())
    .filter((ligne) => ligne.length > 0);
}

function titreDepuisHtml(html: string): string | null {
  const titre = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1];
  const propre = titre ? decoderEntites(titre).replace(/\s+/g, " ").trim() : "";
  return propre.length >= 2 ? propre.slice(0, 160) : null;
}

function adresseDepuisTexte(texte: string): string | null {
  const motif =
    /\b\d{1,4}[^,\n]{2,80},?\s*\b\d{5}\b\s+[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ -]{1,60}/;
  const trouve = motif.exec(texte)?.[0]?.replace(/\s+/g, " ").trim();
  return trouve ? trouve.slice(0, 200) : null;
}

function photosDepuisHtml(html: string): string[] {
  const urls = [...html.matchAll(/<img[^>]+src=["']([^"']+)["']/gi)]
    .map((m) => m[1]!)
    .filter((src) => /^https?:\/\//i.test(src))
    .map((src) => decoderEntites(src));
  return [...new Set(urls)].slice(0, 20);
}

/**
 * Extrait un brouillon depuis un texte collé ou un HTML public déjà lu.
 * Ne devine ni adresse, ni équipement, ni photo : ce qui n'est pas présent
 * dans la source est listé dans `champsManquants`.
 */
export function extraireAnnonce(
  contenu: string,
  url: string | null = null,
): BrouillonAnnonce {
  const source = detecterSource(url);
  const brut = contenu.trim();
  const estHtml = /<html|<body|<p\b|<div\b|<title/i.test(brut);
  const html = estHtml ? brut : "";
  const texte = estHtml ? htmlVersTexte(brut) : brut;
  const lignes = lignesUtiles(texte);

  const titreHtml = html ? titreDepuisHtml(html) : null;
  const premiereLigne = lignes.find(
    (ligne) => ligne.length >= 2 && ligne.length <= 160,
  );
  const titre = titreHtml ?? premiereLigne ?? null;

  const corps = lignes
    .filter((ligne) => ligne !== titre)
    .join("\n")
    .trim();
  const description = corps.length >= 10 ? corps.slice(0, 4_000) : null;

  const adresse = adresseDepuisTexte(texte);
  const equipements = EQUIPEMENTS.filter(([motif]) => motif.test(texte)).map(
    ([, libelle]) => libelle,
  );
  const photos = html ? photosDepuisHtml(html) : [];

  const champsManquants: string[] = [];
  if (!titre) champsManquants.push("titre");
  if (!description) champsManquants.push("description");
  if (!adresse) champsManquants.push("adresse");
  if (equipements.length === 0) champsManquants.push("équipements");
  if (photos.length === 0) champsManquants.push("photos");

  return {
    source,
    urlSource: url,
    titre,
    description,
    adresse,
    equipements,
    photos,
    champsManquants,
  };
}

const SANS_ACCENT: Record<string, string> = {
  à: "a", â: "a", ä: "a", á: "a", ç: "c", é: "e", è: "e", ê: "e", ë: "e",
  í: "i", î: "i", ï: "i", ó: "o", ô: "o", ö: "o", ù: "u", û: "u", ü: "u",
  ÿ: "y", ñ: "n", œ: "oe", æ: "ae",
};

/** Code logement stable dérivé d'un titre : a-z, 0-9, tirets, 2–32. */
export function codeDepuisTitre(titre: string, suffixe = ""): string {
  const base = titre
    .toLowerCase()
    .replace(/[àâäáçéèêëíîïóôöùûüÿñœæ]/g, (c) => SANS_ACCENT[c]!)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, suffixe ? 32 - suffixe.length - 1 : 32)
    .replace(/-+$/g, "");
  const code = `${base || "logement"}${suffixe ? `-${suffixe}` : ""}`
    .slice(0, 32)
    .replace(/-+$/g, "");
  return code;
}
