import { moisValide } from "@/domain/calendrier";

const ONGLETS = new Set(["performance", "revenus", "demande", "exploitation"]);

/**
 * Reconstruit la query de l'écran Rapports après la création d'un partage.
 *
 * Le formulaire est posté sur `?/partager` : la query d'origine est perdue et
 * le paramètre technique `/partager` ne doit pas revenir dans l'URL. Les champs
 * cachés du formulaire portent donc l'onglet, la période, le comparateur et la
 * zone, et cette fonction ne garde que des valeurs reconnues.
 */
export function construireParametresRetourPartage(
  donnees: FormData,
  zoneId: string | null,
  token: string,
): URLSearchParams {
  const params = new URLSearchParams();
  const onglet = String(donnees.get("onglet") ?? "").trim();
  if (ONGLETS.has(onglet)) params.set("onglet", onglet);

  const periode = String(donnees.get("periode") ?? "").trim();
  const ancre = String(donnees.get("ancre") ?? "").trim();
  const mois = String(donnees.get("mois") ?? "").trim();
  if (periode === "personnalisee") {
    params.set("periode", "personnalisee");
    params.set("debut", String(donnees.get("debut") ?? "").trim());
    params.set("fin", String(donnees.get("fin") ?? "").trim());
  } else if (periode === "trimestre" && moisValide(ancre)) {
    params.set("periode", "trimestre");
    params.set("ancre", ancre);
  } else if (periode === "annee" && /^\d{4}$/.test(ancre)) {
    params.set("periode", "annee");
    params.set("ancre", ancre);
  } else if (moisValide(mois)) {
    params.set("mois", mois);
  }

  if (donnees.get("comparer") === "n-1") params.set("comparer", "n-1");
  if (zoneId) params.set("zone", zoneId);
  params.set("partage", token);
  return params;
}
