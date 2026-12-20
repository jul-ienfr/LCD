/**
 * Mise en lignes du guide exporté en PDF (spec 009, US6). Domaine pur : aucune
 * dépendance PDF, pour tester le découpage sans moteur graphique.
 */

/** Découpe un texte en lignes d'au plus `maxCaracteres`, mots entiers. */
export function couperLignes(
  texte: string,
  maxCaracteres: number,
): string[] {
  const largeur = Math.max(10, Math.floor(maxCaracteres));
  const lignes: string[] = [];
  for (const paragraphe of texte.split(/\r?\n/)) {
    if (!paragraphe.trim()) {
      lignes.push("");
      continue;
    }
    let courant = "";
    for (const mot of paragraphe.split(/\s+/)) {
      const essai = courant ? `${courant} ${mot}` : mot;
      if (essai.length <= largeur) {
        courant = essai;
      } else {
        if (courant) lignes.push(courant);
        courant = mot.slice(0, largeur);
      }
    }
    lignes.push(courant);
  }
  return lignes;
}
