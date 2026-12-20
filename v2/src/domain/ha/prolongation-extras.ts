/**
 * Prolongation et départ tardif (spec 008, T024 / US6).
 *
 * Un départ tardif déjà demandé ou validé n'a plus d'objet quand le séjour est
 * prolongé d'une nuit : la prolongation le remplace. Un départ tardif déjà
 * FACTURÉ ne se rembourse pas tout seul ; son montant est donc déduit de la
 * prolongation, pour qu'il ne soit jamais payé deux fois.
 *
 * Domaine pur : aucune base, aucun réseau.
 */

export interface ExtraProlongation {
  id: string;
  type: string;
  statut: string;
  prixCentimes: number;
}

export interface AjustementProlongation {
  /** Montant des nuits ajoutées, crédit du départ tardif déduit. */
  montantAjouteCentimes: number;
  /** Part déjà facturée d'un départ tardif, déduite (0 si aucun). */
  creditDepartTardifCentimes: number;
  /** Demandes non facturées à refuser : la prolongation les remplace. */
  extrasARefuser: string[];
}

export function ajusterProlongationParExtras(
  montantNuitsCentimes: number,
  extras: readonly ExtraProlongation[],
): AjustementProlongation {
  let credit = 0;
  const aRefuser: string[] = [];

  for (const extra of extras) {
    if (extra.type !== "depart-tardif") continue;
    if (extra.statut === "facturee") {
      credit += Math.max(0, extra.prixCentimes);
    } else if (extra.statut === "demande" || extra.statut === "validee") {
      aRefuser.push(extra.id);
    }
  }

  return {
    montantAjouteCentimes: Math.max(0, montantNuitsCentimes - credit),
    creditDepartTardifCentimes: credit,
    extrasARefuser: aRefuser,
  };
}
