import type { Facture } from "@/domain/facture";
import type {
  FactureEntrante,
  FactureEntranteAnalysee,
} from "@/domain/facture-entrante";
import type {
  FormatElectronique,
  ParametresFacturationElectronique,
  StatutElectronique,
} from "@/domain/facturation-electronique";

export interface EmissionElectroniqueData {
  tenantId: string;
  factureId: string;
  statut: StatutElectronique;
  format: FormatElectronique | null;
  fichier: string | null;
  erreur: string | null;
  emiseLe: Date | null;
}

export interface CreerFactureEntranteData extends FactureEntranteAnalysee {
  tenantId: string;
  empreinte: string;
  contenuXml: string;
}

/** Persistance du module de facturation électronique intégré (FR-013/014). */
export interface FacturationElectroniqueRepository {
  /** Enregistre le résultat d'une émission (ou d'un échec) sur la facture. */
  enregistrerEmission(data: EmissionElectroniqueData): Promise<Facture | null>;
  trouverParametres(
    tenantId: string,
  ): Promise<ParametresFacturationElectronique | null>;
  enregistrerParametres(
    params: ParametresFacturationElectronique,
  ): Promise<ParametresFacturationElectronique>;
  trouverEntranteParEmpreinte(
    tenantId: string,
    empreinte: string,
  ): Promise<FactureEntrante | null>;
  trouverEntrante(tenantId: string, id: string): Promise<FactureEntrante | null>;
  creerEntrante(data: CreerFactureEntranteData): Promise<FactureEntrante>;
  listerEntrantes(tenantId: string): Promise<FactureEntrante[]>;
  rapprocherEntrante(
    tenantId: string,
    id: string,
    depenseId: string,
  ): Promise<FactureEntrante | null>;
}
