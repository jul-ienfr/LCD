/** Avis publié exposé au site public (T609). */
export interface AvisPublieSite {
  id: string;
  note: number | null;
  commentaire: string | null;
  publieLe: string | null;
}

/**
 * Libellés de secours des blocs éditoriaux quand l'auteur n'a pas saisi de
 * texte pour le bloc. Lus dans la section invité `sitePages` (18 langues),
 * résolue côté serveur et passées par la page.
 */
export interface LibellesBlocs {
  defautHeroTitre: string;
  defautHeroLibelle: string;
  defautEquipementsTitre: string;
  defautCarteTitre: string;
  defautCarteOuvrir: string;
  defautAvisTitre: string;
  avisVoyageur: string;
  avisVoyageurVerifie: string;
  defautCtaTitre: string;
  defautCtaLibelle: string;
  defautFaqTitre: string;
}

export function texte(
  contenu: Record<string, unknown>,
  cle: string,
  repli = "",
): string {
  const valeur = contenu[cle];
  return typeof valeur === "string" && valeur.trim() ? valeur.trim() : repli;
}

export function tableau(
  contenu: Record<string, unknown>,
  cle: string,
): unknown[] {
  const valeur = contenu[cle];
  return Array.isArray(valeur) ? valeur : [];
}

export function objet(
  valeur: unknown,
): Record<string, unknown> | null {
  return typeof valeur === "object" && valeur !== null && !Array.isArray(valeur)
    ? (valeur as Record<string, unknown>)
    : null;
}

export function texteDe(
  valeur: unknown,
  cle: string,
  repli = "",
): string {
  const record = objet(valeur);
  return record ? texte(record, cle, repli) : repli;
}
