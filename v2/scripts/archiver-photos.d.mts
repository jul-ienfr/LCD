export function horodatage(date?: Date): string;

export function fichiersDe(dossier: string): string[];

export interface EntreeManifestePhotos {
  archive: string;
  sha256: string;
  fichiersVivants: number;
  fichiersArchives: number;
  octets: number;
  prisLe?: string;
}

export function manifestePhotos(entree: EntreeManifestePhotos): {
  version: number;
  archive: string;
  sha256: string;
  fichiers: number;
  fichiersArchive: number;
  octets: number;
  complet: boolean;
  prisLe: string;
};

export const PREFIXE_PHOTOS: string;
