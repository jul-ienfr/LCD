/**
 * Recommandations de lieux du guide voyageur (spec 009, US6).
 * Domaine pur : validation et filtre d'affichage, sans base ni framework.
 */

export const CATEGORIES_LIEU = [
  "restaurant",
  "cafe",
  "commerce",
  "activite",
  "plage",
  "service",
  "autre",
] as const;

export type CategorieLieu = (typeof CATEGORIES_LIEU)[number];

export const LIBELLES_CATEGORIE_LIEU: Record<CategorieLieu, string> = {
  restaurant: "Restaurant",
  cafe: "Café",
  commerce: "Commerce",
  activite: "Activité",
  plage: "Plage",
  service: "Service",
  autre: "Autre",
};

export interface RecommandationLieu {
  id: string;
  tenantId: string;
  logementId: string;
  nom: string;
  categorie: CategorieLieu;
  adresse: string | null;
  url: string | null;
  description: string | null;
  visibleGuide: boolean;
  ordre: number;
  createdAt: Date;
  updatedAt: Date;
}

export function categorieLieuValide(
  valeur: string,
): valeur is CategorieLieu {
  return (CATEGORIES_LIEU as readonly string[]).includes(valeur);
}

export function urlLieuValide(url: string | null | undefined): boolean {
  if (!url) return true;
  try {
    const analyse = new URL(url);
    return analyse.protocol === "http:" || analyse.protocol === "https:";
  } catch {
    return false;
  }
}

export function nomLieuValide(nom: string): boolean {
  const valeur = nom.trim();
  return valeur.length >= 2 && valeur.length <= 120;
}

/** Lieux réellement affichés : visibles, triés par ordre puis nom. */
export function recommandationsVisibles<T extends Pick<
  RecommandationLieu,
  "visibleGuide" | "ordre" | "nom"
>>(lieux: readonly T[]): T[] {
  return lieux
    .filter((lieu) => lieu.visibleGuide)
    .sort((a, b) =>
      a.ordre !== b.ordre ? a.ordre - b.ordre : a.nom.localeCompare(b.nom),
    );
}
