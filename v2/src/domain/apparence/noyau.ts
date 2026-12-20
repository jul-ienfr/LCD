/**
 * Noyau partagé de l'identité du site et de l'apparence.
 *
 * Ce module est volontairement sans dépendance : ni import d'autre fichier du
 * domaine, ni lecture d'environnement. Les validateurs purs de l'identité
 * vivent ici afin d'éviter que `domain/apparence` et `domain/identite-site`
 * se référencent mutuellement (T032 Archify COUP-c8d0ec111bc1).
 */

export interface IdentiteSite {
  nom: string;
  logoUrl: string | null;
  emailContact: string | null;
  telephoneContact: string | null;
  adresseContact: string | null;
  accent: string | null;
}

export const IDENTITE_SANS_MARQUE: Omit<IdentiteSite, "nom"> = {
  logoUrl: null,
  emailContact: null,
  telephoneContact: null,
  adresseContact: null,
  accent: null,
};

export function urlLogoValide(valeur: string): boolean {
  if (valeur.length > 500 || valeur.startsWith("//")) return false;
  if (valeur.startsWith("/")) return !valeur.includes("\\");
  try {
    const url = new URL(valeur);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

export function emailContactValide(valeur: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/u.test(valeur);
}

export function telephoneContactValide(valeur: string): boolean {
  return /^\+?[0-9 ().-]{6,30}$/u.test(valeur);
}

export function adresseContactValide(valeur: string): boolean {
  return valeur.length <= 200 && !/[<>]/u.test(valeur);
}

export function nomMarqueValide(valeur: string): boolean {
  return valeur.length >= 2 && valeur.length <= 60 && !/[<>]/u.test(valeur);
}
