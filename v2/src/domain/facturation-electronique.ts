/**
 * Facturation électronique intégrée au SaaS (spec 011, FR-013 / FR-014).
 *
 * Module pur : formats structurés produits par LCD, cycle de statut
 * électronique d'une facture, paramètres par pays/tenant. Aucun appel à une
 * plateforme agréée externe : le fichier est produit, stocké et téléchargeable
 * depuis le SaaS, avec piste d'audit et rejeu en cas d'échec d'émission.
 */

export const FORMATS_ELECTRONIQUES = ["factur-x", "ubl", "cii"] as const;
export type FormatElectronique = (typeof FORMATS_ELECTRONIQUES)[number];

export const STATUTS_ELECTRONIQUES = [
  "non_emise",
  "emise",
  "echec",
  "annulee",
] as const;
export type StatutElectronique = (typeof STATUTS_ELECTRONIQUES)[number];

/** Transitions autorisées du cycle électronique d'une facture. */
export const TRANSITIONS_ELECTRONIQUES: Record<
  StatutElectronique,
  readonly StatutElectronique[]
> = {
  non_emise: ["emise", "echec"],
  echec: ["emise", "echec"],
  emise: ["annulee"],
  annulee: [],
};

export const PAYS_FACTURATION_DEFAUT = "FR";

export interface ParametresFacturationElectronique {
  tenantId: string;
  pays: string;
  formats: FormatElectronique[];
}

export function parametresFacturationParDefaut(
  tenantId: string,
): ParametresFacturationElectronique {
  return {
    tenantId,
    pays: PAYS_FACTURATION_DEFAUT,
    formats: formatsParDefautPourPays(PAYS_FACTURATION_DEFAUT),
  };
}

export function transitionElectroniqueValide(
  actuel: StatutElectronique,
  cible: StatutElectronique,
): boolean {
  return TRANSITIONS_ELECTRONIQUES[actuel].includes(cible);
}

/** Code pays ISO 3166-1 alpha-2 en majuscules (FR, DE, BE…). */
export function paysFacturationValide(pays: string): boolean {
  return /^[A-Z]{2}$/.test(pays);
}

export function estFormatElectronique(
  valeur: string,
): valeur is FormatElectronique {
  return (FORMATS_ELECTRONIQUES as readonly string[]).includes(valeur);
}

/** Au moins un format, sans doublon, chacun dans la liste supportée. */
export function formatsActifsValides(formats: readonly string[]): boolean {
  return (
    formats.length > 0 &&
    new Set(formats).size === formats.length &&
    formats.every(estFormatElectronique)
  );
}

/** Format proposé par défaut selon le pays du tenant. */
export function formatsParDefautPourPays(pays: string): FormatElectronique[] {
  return pays === "FR" ? ["factur-x"] : ["ubl"];
}

/** Premier format actif choisi par le tenant, sinon défaut du pays. */
export function choisirFormatActif(params: {
  pays: string;
  formats: readonly FormatElectronique[];
}): FormatElectronique {
  const depuisTenant = params.formats[0];
  if (depuisTenant) return depuisTenant;
  return params.pays === "FR" ? "factur-x" : "ubl";
}

export function nomFichierElectronique(
  numeroFacture: string,
  format: FormatElectronique,
): string {
  return `${numeroFacture}.${format}.xml`;
}
