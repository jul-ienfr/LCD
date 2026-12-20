import { ErreurMetier } from "./erreurs";
import { dateIsoValide } from "./calendrier";
import { sejourValide } from "./planning";

export type StatutDemandeSejour =
  | "nouvelle"
  | "qualifiee"
  | "convertie"
  | "refusee";

export interface DemandeSejour {
  id: string;
  tenantId: string;
  ref: string;
  logementId: string | null;
  nom: string;
  email: string;
  telephone: string | null;
  arrivee: string | null;
  depart: string | null;
  voyageurs: number;
  message: string | null;
  statut: StatutDemandeSejour;
  motifRefus: string | null;
  reservationId: string | null;
  source: string;
  createdAt: Date;
  updatedAt: Date;
}

export const TRANSITIONS_DEMANDE: Record<
  StatutDemandeSejour,
  StatutDemandeSejour[]
> = {
  nouvelle: ["qualifiee", "refusee", "convertie"],
  qualifiee: ["convertie", "refusee"],
  convertie: [],
  refusee: [],
};

export function transitionDemandeAutorisee(
  de: StatutDemandeSejour,
  vers: StatutDemandeSejour,
): boolean {
  return TRANSITIONS_DEMANDE[de].includes(vers);
}

export function messageDemandeValide(message?: string | null): boolean {
  return !message || message.trim().length <= 4000;
}

export interface MotifRefusStat {
  motif: string;
  nombre: number;
}

/**
 * Motifs de refus les plus fréquents d'une période. Seules les demandes
 * refusées comptent ; un motif absent ou vide va dans « sans motif ».
 * Le regroupement ignore la casse et les espaces superflus.
 */
export function motifsRefusFrequents(
  demandes: readonly Pick<DemandeSejour, "statut" | "motifRefus">[],
): MotifRefusStat[] {
  const compteurs = new Map<string, { motif: string; nombre: number }>();
  for (const demande of demandes) {
    if (demande.statut !== "refusee") continue;
    const motif = (demande.motifRefus ?? "").trim().replace(/\s+/g, " ");
    const cle = motif.toLowerCase();
    const existant = compteurs.get(cle);
    if (existant) {
      existant.nombre += 1;
    } else {
      compteurs.set(cle, { motif, nombre: 1 });
    }
  }
  return [...compteurs.values()].sort(
    (a, b) => b.nombre - a.nombre || a.motif.localeCompare(b.motif),
  );
}

/**
 * Une demande arrive d'un formulaire public : elle est donc traitée comme
 * non fiable. Seules des valeurs bornées sont acceptées, et les dates sont
 * facultatives (une demande peut être une simple question).
 */
export function validerDemandeSejour(input: {
  nom: string;
  email: string;
  telephone?: string | null;
  arrivee?: string | null;
  depart?: string | null;
  voyageurs?: number;
  message?: string | null;
}): void {
  const nom = input.nom.trim();
  if (nom.length < 2 || nom.length > 120) {
    throw new ErreurMetier(
      "SITE_INVALIDE",
      "Le nom doit contenir entre 2 et 120 caractères.",
    );
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) {
    throw new ErreurMetier("SITE_INVALIDE", "Adresse email invalide.");
  }
  const telephone = input.telephone?.trim() ?? "";
  if (telephone.length > 40) {
    throw new ErreurMetier("SITE_INVALIDE", "Numéro de téléphone trop long.");
  }
  const voyageurs = input.voyageurs ?? 1;
  if (!Number.isInteger(voyageurs) || voyageurs < 1 || voyageurs > 20) {
    throw new ErreurMetier(
      "SITE_INVALIDE",
      "Le nombre de voyageurs doit être entre 1 et 20.",
    );
  }
  if (!messageDemandeValide(input.message)) {
    throw new ErreurMetier("SITE_INVALIDE", "Message trop long (4000 max).");
  }
  const arrivee = input.arrivee?.trim() || null;
  const depart = input.depart?.trim() || null;
  if ((arrivee === null) !== (depart === null)) {
    throw new ErreurMetier(
      "SITE_INVALIDE",
      "Indiquez les deux dates, ou aucune.",
    );
  }
  if (arrivee && depart) {
    if (!dateIsoValide(arrivee) || !dateIsoValide(depart)) {
      throw new ErreurMetier("SITE_INVALIDE", "Dates invalides.");
    }
    if (!sejourValide(arrivee, depart)) {
      throw new ErreurMetier(
        "SITE_INVALIDE",
        "Le départ doit suivre l'arrivée.",
      );
    }
  }
}
