import { ErreurMetier } from "./erreurs";

export type StatutAvis = "publie" | "masque";

export type SourceAvis =
  | "direct"
  | "airbnb"
  | "booking"
  | "abritel"
  | "google"
  | "site"
  | "autre";

export const SOURCES_AVIS: readonly SourceAvis[] = [
  "direct",
  "airbnb",
  "booking",
  "abritel",
  "google",
  "site",
  "autre",
];

export const LIBELLES_SOURCE_AVIS: Record<SourceAvis, string> = {
  direct: "Direct",
  airbnb: "Airbnb",
  booking: "Booking",
  abritel: "Abritel",
  google: "Google",
  site: "Site LCD",
  autre: "Autre",
};

export function sourceAvisValide(source: string): source is SourceAvis {
  return (SOURCES_AVIS as readonly string[]).includes(source);
}

export interface Avis {
  id: string;
  tenantId: string;
  logementId: string;
  /** Null pour un avis importé d'une plateforme sans réservation locale. */
  reservationId: string | null;
  ref: string;
  nom: string;
  note: number;
  commentaire: string;
  source?: SourceAvis;
  externalId?: string | null;
  dateExterne?: string | null;
  reponse?: string | null;
  repondLe?: Date | null;
  statut: StatutAvis;
  createdAt: Date;
  updatedAt: Date;
}

export const COMMENTAIRE_MAX = 1200;

export function noteAvisValide(note: number): boolean {
  return Number.isInteger(note) && note >= 1 && note <= 5;
}

export function validerAvis(input: {
  note: number;
  commentaire?: string;
  nom: string;
}): { note: number; commentaire: string; nom: string } {
  const nom = input.nom.trim();
  const commentaire = (input.commentaire ?? "").trim();
  if (nom.length < 2 || nom.length > 80) {
    throw new ErreurMetier(
      "AVIS_INVALIDE",
      "Le nom doit contenir 2 à 80 caractères.",
    );
  }
  if (!noteAvisValide(input.note)) {
    throw new ErreurMetier(
      "AVIS_INVALIDE",
      "La note doit être comprise entre 1 et 5.",
    );
  }
  if (commentaire.length > COMMENTAIRE_MAX) {
    throw new ErreurMetier(
      "AVIS_INVALIDE",
      `Le commentaire est limité à ${COMMENTAIRE_MAX} caractères.`,
    );
  }
  return { note: input.note, commentaire, nom };
}

export function moyenneAvis(notes: readonly number[]): number | null {
  if (notes.length === 0) return null;
  const total = notes.reduce((somme, note) => somme + note, 0);
  return Math.round((total / notes.length) * 10) / 10;
}

/** Moyenne et volume par plateforme, pour l'écran hôte. */
export function moyenneParSource(
  avis: readonly Pick<Avis, "note" | "source">[],
): { source: SourceAvis; moyenne: number | null; nombre: number }[] {
  return SOURCES_AVIS.map((source) => {
    const notes = avis
      .filter((entree) => (entree.source ?? "direct") === source)
      .map((entree) => entree.note);
    return {
      source,
      moyenne: moyenneAvis(notes),
      nombre: notes.length,
    };
  }).filter((entree) => entree.nombre > 0);
}

export interface MoyenneLogementSource {
  logementId: string;
  source: SourceAvis;
  nombre: number;
  moyenne: number | null;
  repondus: number;
  tauxReponse: number | null;
}

/** Moyenne, volume et taux de réponse par logement et par plateforme. */
export function moyennesParLogementSource(
  avis: readonly Pick<
    Avis,
    "logementId" | "note" | "source" | "reponse" | "repondLe"
  >[],
): MoyenneLogementSource[] {
  const groupes = new Map<
    string,
    { logementId: string; source: SourceAvis; notes: number[]; repondus: number }
  >();
  for (const entree of avis) {
    const source = entree.source ?? "direct";
    const cle = `${entree.logementId}|${source}`;
    const groupe = groupes.get(cle) ?? {
      logementId: entree.logementId,
      source,
      notes: [],
      repondus: 0,
    };
    groupe.notes.push(entree.note);
    if ((entree.reponse ?? "").trim() || entree.repondLe) groupe.repondus += 1;
    groupes.set(cle, groupe);
  }
  return [...groupes.values()]
    .map((groupe) => ({
      logementId: groupe.logementId,
      source: groupe.source,
      nombre: groupe.notes.length,
      moyenne: moyenneAvis(groupe.notes),
      repondus: groupe.repondus,
      tauxReponse: groupe.repondus / groupe.notes.length,
    }))
    .sort(
      (a, b) =>
        b.nombre - a.nombre || a.logementId.localeCompare(b.logementId),
    );
}

/** Réponse publique à un avis : 2 à 1 000 caractères. */
export function validerReponseAvis(reponse: string): string {
  const valeur = reponse.trim();
  if (valeur.length < 2 || valeur.length > 1_000) {
    throw new ErreurMetier(
      "AVIS_INVALIDE",
      "La réponse doit faire 2 à 1000 caractères.",
    );
  }
  return valeur;
}
