import {
  sourceAvisValide,
  validerAvis,
  type Avis,
  type SourceAvis,
} from "@/domain/avis";
import { ErreurMetier } from "@/domain/erreurs";
import type { AvisRepository } from "../ports/avis-repository";

export interface ImporterAvisInput {
  tenantId: string;
  logementId: string;
  source: string;
  externalId: string;
  nom: string;
  note: number;
  commentaire?: string;
  /** Date d'origine de l'avis (AAAA-MM-JJ). */
  dateExterne?: string | null;
}

export interface ResultatImportAvis {
  avis: Avis;
  dejaImporte: boolean;
}

function dateValide(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const ms = Date.parse(`${date}T00:00:00Z`);
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === date;
}

/**
 * Importe un avis depuis l'extranet d'une plateforme. Aucune lecture
 * automatique d'OTA : l'hôte saisit l'avis. La déduplication repose sur
 * `(source, external_id)` — rejouer le même import renvoie l'avis existant.
 */
export class ImporterAvis {
  constructor(private readonly avis: AvisRepository) {}

  async executer(input: ImporterAvisInput): Promise<ResultatImportAvis> {
    if (!sourceAvisValide(input.source) || input.source === "direct") {
      throw new ErreurMetier(
        "AVIS_INVALIDE",
        "Choisissez la plateforme d'origine de l'avis.",
      );
    }
    const source: SourceAvis = input.source;
    const externalId = input.externalId.trim();
    if (externalId.length < 2 || externalId.length > 120) {
      throw new ErreurMetier(
        "AVIS_INVALIDE",
        "L'identifiant de l'avis doit faire 2 à 120 caractères.",
      );
    }
    const { nom, note, commentaire } = validerAvis({
      nom: input.nom,
      note: input.note,
      commentaire: input.commentaire,
    });
    const dateExterne = input.dateExterne?.trim() || null;
    if (dateExterne && !dateValide(dateExterne)) {
      throw new ErreurMetier("AVIS_INVALIDE", "Date d'avis invalide.");
    }

    const existant = await this.avis.trouverParExterne(
      input.tenantId,
      source,
      externalId,
    );
    if (existant) return { avis: existant, dejaImporte: true };

    const avis = await this.avis.creer({
      tenantId: input.tenantId,
      logementId: input.logementId,
      reservationId: null,
      ref: `ota-${source}-${externalId}`.slice(0, 64),
      nom,
      note,
      commentaire,
      source,
      externalId,
      dateExterne,
    });
    return { avis, dejaImporte: false };
  }
}
