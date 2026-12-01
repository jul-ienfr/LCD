export const PREFIXE_ARTEFACT: string;
export const PREFIXE_PHOTOS: string;

export function runDeCopie(nom: unknown): string | null;

export function photosCouvertes(
  artefacts: unknown[],
  nomCopie: string | null,
): boolean;

export function artefactsSauvegarde(artefacts: unknown[]): Array<{
  name: string;
  created_at?: string;
  expires_at?: string;
}>;

export function etatCopieHorsSite(
  artefacts: unknown[],
  maintenant: Date,
  ageMaxHeures?: number,
): {
  present: boolean;
  ageHeures: number | null;
  nom: string | null;
  expireLe: string | null;
  conforme: boolean;
  photos: boolean;
};
