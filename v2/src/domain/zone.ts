/**
 * FR-051 — Zones opérationnelles.
 *
 * Référentiel par tenant : un nom unique, une couleur facultative (format
 * `#rrggbb`) et une description. Un logement peut être rattaché à une zone ;
 * le planning et le dispatch s'en servent comme filtre.
 */

import { ErreurMetier } from "./erreurs";

export interface ZoneOperationnelle {
  id: string;
  tenantId: string;
  nom: string;
  couleur: string | null;
  description: string | null;
}

export interface ZoneInput {
  tenantId: string;
  nom: string;
  couleur?: string | null;
  description?: string | null;
}

const COULEUR_RE = /^#[0-9a-fA-F]{6}$/;

export function couleurZoneValide(couleur: string): boolean {
  return COULEUR_RE.test(couleur);
}

export function validerZone(input: ZoneInput): void {
  const nom = input.nom.trim();
  if (nom.length < 2 || nom.length > 80) {
    throw new ErreurMetier(
      "ZONE_INVALIDE",
      "Le nom de la zone doit faire entre 2 et 80 caractères.",
    );
  }
  if (input.couleur && !couleurZoneValide(input.couleur)) {
    throw new ErreurMetier("ZONE_INVALIDE", "Couleur attendue au format #rrggbb.");
  }
  if (input.description && input.description.length > 500) {
    throw new ErreurMetier("ZONE_INVALIDE", "Description limitée à 500 caractères.");
  }
}
