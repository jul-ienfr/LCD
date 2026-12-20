import {
  codeDepuisTitre,
  domaineImportable,
  extraireAnnonce,
  type BrouillonAnnonce,
} from "@/domain/import-annonce";
import { ErreurMetier } from "@/domain/erreurs";
import type { Logement, ModeReservationLogement } from "@/domain/logement";
import { CreerLogement } from "./creer-logement";
import type { LogementRepository } from "../ports/logement-repository";
import type {
  ImportAnnonceRepository,
  LecteurAnnonce,
} from "../ports/import-annonce-repository";

export interface PrevisualiserAnnonceInput {
  tenantId: string;
  url?: string;
  contenu?: string;
}

export interface ResultatPrevisualisation {
  importId: string;
  brouillon: BrouillonAnnonce;
  /** Vrai si un brouillon existant pour la même URL a été mis à jour. */
  repris: boolean;
}

export interface ConfirmerImportInput {
  tenantId: string;
  importId: string;
  code?: string;
  nom?: string;
  adresse?: string;
  modeReservation?: ModeReservationLogement;
}

export interface ResultatImport {
  logement: Logement;
  dejaValide: boolean;
}

function texteOuNull(valeur: unknown): string | null {
  return typeof valeur === "string" && valeur.trim() ? valeur : null;
}

function brouillonDepuisDonnees(
  donnees: Record<string, unknown>,
): BrouillonAnnonce {
  return {
    source: (donnees.source as BrouillonAnnonce["source"]) ?? "autre",
    urlSource: texteOuNull(donnees.urlSource),
    titre: texteOuNull(donnees.titre),
    description: texteOuNull(donnees.description),
    adresse: texteOuNull(donnees.adresse),
    equipements: Array.isArray(donnees.equipements)
      ? donnees.equipements.filter((e): e is string => typeof e === "string")
      : [],
    photos: Array.isArray(donnees.photos)
      ? donnees.photos.filter((p): p is string => typeof p === "string")
      : [],
    champsManquants: Array.isArray(donnees.champsManquants)
      ? donnees.champsManquants.filter(
          (c): c is string => typeof c === "string",
        )
      : [],
  };
}

/**
 * Importe une annonce en deux temps : prévisualisation (aucune écriture de
 * logement) puis confirmation (création du logement). Une annonce déjà
 * validée pour la même URL n'est jamais dupliquée.
 */
export class ImporterAnnonce {
  constructor(
    private readonly imports: ImportAnnonceRepository,
    private readonly logements: LogementRepository,
    private readonly lecteur?: LecteurAnnonce,
  ) {}

  async previsualiser(
    input: PrevisualiserAnnonceInput,
  ): Promise<ResultatPrevisualisation> {
    const url = input.url?.trim() ?? "";
    let contenu = input.contenu?.trim() ?? "";

    if (!url && !contenu) {
      throw new ErreurMetier(
        "IMPORT_ILLISIBLE",
        "Collez un lien d'annonce ou le texte de l'annonce.",
      );
    }
    if (url && !domaineImportable(url)) {
      throw new ErreurMetier(
        "IMPORT_NON_AUTORISE",
        "Les conditions d'utilisation de ce site interdisent la lecture automatique. Copiez le texte de l'annonce dans le champ prévu.",
      );
    }
    if (!contenu && url && this.lecteur) {
      contenu = (await this.lecteur.lire(url))?.trim() ?? "";
    }
    if (!contenu) {
      throw new ErreurMetier(
        "IMPORT_ILLISIBLE",
        "Le lien n'a pas livré de contenu lisible. Collez le texte de l'annonce.",
      );
    }

    const brouillon = extraireAnnonce(contenu, url || null);
    if (!brouillon.titre && !brouillon.description) {
      throw new ErreurMetier(
        "IMPORT_ILLISIBLE",
        "Aucun titre ni description exploitables dans ce contenu.",
      );
    }

    const existant = url
      ? await this.imports.trouverParUrl(input.tenantId, url)
      : null;
    if (existant?.statut === "valide") {
      throw new ErreurMetier(
        "IMPORT_DOUBLON",
        "Cette annonce a déjà été importée pour ce compte.",
      );
    }

    const donnees = { ...brouillon } as unknown as Record<string, unknown>;
    const enregistre =
      existant && existant.statut === "brouillon"
        ? await this.imports.mettreAJourBrouillon(
            input.tenantId,
            existant.id,
            donnees,
          )
        : await this.imports.creer({
            tenantId: input.tenantId,
            urlSource: url || null,
            donnees,
          });

    return {
      importId: enregistre.id,
      brouillon,
      repris: Boolean(existant),
    };
  }

  async confirmer(input: ConfirmerImportInput): Promise<ResultatImport> {
    const importe = await this.imports.trouverParId(
      input.tenantId,
      input.importId,
    );
    if (!importe) {
      throw new ErreurMetier(
        "IMPORT_ILLISIBLE",
        "Cet import n'existe pas.",
      );
    }
    if (importe.statut === "valide" && importe.logementId) {
      const existant = await this.logements.trouverParId(
        input.tenantId,
        importe.logementId,
      );
      if (existant) return { logement: existant, dejaValide: true };
    }

    const brouillon = brouillonDepuisDonnees(importe.donnees);
    const nom = input.nom?.trim() || brouillon.titre?.trim() || "";
    if (!nom) {
      throw new ErreurMetier(
        "IMPORT_ILLISIBLE",
        "Donnez un nom au logement avant de confirmer.",
      );
    }
    const code = input.code?.trim().toLowerCase() || codeDepuisTitre(nom);

    const logement = await new CreerLogement(this.logements).executer({
      tenantId: input.tenantId,
      code,
      nom,
      adresse: input.adresse?.trim() || brouillon.adresse || undefined,
      modeReservation: input.modeReservation,
    });

    await this.imports.marquerValide(
      input.tenantId,
      importe.id,
      logement.id,
    );
    return { logement, dejaValide: false };
  }
}
