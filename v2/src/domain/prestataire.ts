import { ErreurMetier } from "./erreurs";
import { assuranceRcValide } from "./utilisateur";
import type { TypeMission } from "./mission";

/**
 * FR-049 — annuaire des prestataires.
 *
 * Les spécialités reprennent les types de mission afin que le dispatch puisse
 * confronter l'annuaire à la mission réelle. Une liste vide signifie
 * « polyvalent » et une liste de zones vide signifie « toutes les zones » :
 * les comptes historiques restent ainsi dispatchables après migration.
 */
export const SPECIALITES_PRESTATAIRE = [
  "menage",
  "maintenance",
  "accueil",
  "autre",
] as const;

export type SpecialitePrestataire = (typeof SPECIALITES_PRESTATAIRE)[number];

export const LIBELLES_SPECIALITE_PRESTATAIRE: Record<
  SpecialitePrestataire,
  string
> = {
  menage: "Ménage",
  maintenance: "Maintenance",
  accueil: "Accueil",
  autre: "Autre",
};

export const TELEPHONE_PRESTATAIRE_MAX = 30;
export const TARIF_HORAIRE_MAX_CENTIMES = 10_000_000;

export interface ZonePrestataire {
  id: string;
  nom: string;
}

export interface ProfilPrestataire {
  userId: string;
  tenantId: string;
  nom: string;
  email: string;
  telephone: string | null;
  specialites: SpecialitePrestataire[];
  tarifHoraireCentimes: number | null;
  zones: ZonePrestataire[];
  rcExpireLe: string | null;
  actif: boolean;
}

export function specialitePrestataireValide(
  valeur: string,
): valeur is SpecialitePrestataire {
  return (SPECIALITES_PRESTATAIRE as readonly string[]).includes(valeur);
}

export function normaliserSpecialites(
  valeurs: readonly string[],
): SpecialitePrestataire[] {
  const retenues = new Set<SpecialitePrestataire>();
  for (const brute of valeurs) {
    const valeur = brute.trim().toLowerCase();
    if (!valeur) continue;
    if (!specialitePrestataireValide(valeur)) {
      throw new ErreurMetier(
        "PRESTATAIRE_INVALIDE",
        `Spécialité inconnue : ${brute}.`,
      );
    }
    retenues.add(valeur);
  }
  return SPECIALITES_PRESTATAIRE.filter((valeur) => retenues.has(valeur));
}

export function normaliserTelephone(
  valeur: string | null | undefined,
): string | null {
  const telephone = (valeur ?? "").trim();
  if (!telephone) return null;
  if (
    telephone.length > TELEPHONE_PRESTATAIRE_MAX ||
    !/^[+0-9 ().-]+$/.test(telephone)
  ) {
    throw new ErreurMetier(
      "PRESTATAIRE_INVALIDE",
      `Téléphone invalide (${TELEPHONE_PRESTATAIRE_MAX} caractères maximum).`,
    );
  }
  return telephone;
}

export function validerTarifHoraire(
  valeur: number | null | undefined,
): number | null {
  if (valeur === null || valeur === undefined) return null;
  if (
    !Number.isInteger(valeur) ||
    valeur < 0 ||
    valeur > TARIF_HORAIRE_MAX_CENTIMES
  ) {
    throw new ErreurMetier(
      "PRESTATAIRE_INVALIDE",
      "Le tarif horaire doit être un montant positif raisonnable.",
    );
  }
  return valeur;
}

export interface ProfilPrestataireValide {
  telephone: string | null;
  specialites: SpecialitePrestataire[];
  tarifHoraireCentimes: number | null;
  zoneIds: string[];
}

export function validerProfilPrestataire(input: {
  telephone?: string | null;
  specialites?: readonly string[];
  tarifHoraireCentimes?: number | null;
  zoneIds?: readonly string[];
}): ProfilPrestataireValide {
  const zoneIds = [...new Set((input.zoneIds ?? []).map((id) => id.trim()))]
    .filter(Boolean)
    .sort();
  return {
    telephone: normaliserTelephone(input.telephone),
    specialites: normaliserSpecialites(input.specialites ?? []),
    tarifHoraireCentimes: validerTarifHoraire(input.tarifHoraireCentimes),
    zoneIds,
  };
}

/**
 * Compatibilité pour le dispatch : le prestataire doit être actif, couvert par
 * sa RC, et soit polyvalent / rattaché à toutes les zones (listes vides), soit
 * explicitement compétent pour le type et la zone de la mission.
 */
export function prestataireCompatible(
  profil: Pick<
    ProfilPrestataire,
    "actif" | "rcExpireLe" | "specialites" | "zones"
  >,
  mission: {
    type: TypeMission | string;
    zoneId?: string | null;
    aujourdHui: string;
  },
): boolean {
  if (!profil.actif) return false;
  if (!assuranceRcValide(profil.rcExpireLe, mission.aujourdHui)) return false;
  if (
    profil.specialites.length > 0 &&
    !(profil.specialites as readonly string[]).includes(mission.type)
  ) {
    return false;
  }
  if (
    mission.zoneId &&
    profil.zones.length > 0 &&
    !profil.zones.some((zone) => zone.id === mission.zoneId)
  ) {
    return false;
  }
  return true;
}

/** Filtre explicite de l'annuaire : une spécialité ou une zone demandée doit
 * être portée par le profil. */
export function profilCorrespondAuFiltre(
  profil: Pick<ProfilPrestataire, "specialites" | "zones">,
  filtre: { specialite?: string; zoneId?: string },
): boolean {
  if (
    filtre.specialite &&
    !(profil.specialites as readonly string[]).includes(filtre.specialite)
  ) {
    return false;
  }
  if (filtre.zoneId && !profil.zones.some((zone) => zone.id === filtre.zoneId)) {
    return false;
  }
  return true;
}

/** Les tarifs nuls passent après les tarifs connus, puis ordre alphabétique. */
export function trierPrestataires(
  profils: readonly ProfilPrestataire[],
): ProfilPrestataire[] {
  return [...profils].sort((a, b) => {
    const tarifA = a.tarifHoraireCentimes ?? Number.POSITIVE_INFINITY;
    const tarifB = b.tarifHoraireCentimes ?? Number.POSITIVE_INFINITY;
    if (tarifA !== tarifB) return tarifA - tarifB;
    return a.nom.localeCompare(b.nom, "fr");
  });
}
