import type {
  CreerFactureEntranteData,
  EmissionElectroniqueData,
  FacturationElectroniqueRepository,
} from "@/application/ports/facturation-electronique-repository";
import type { Facture } from "@/domain/facture";
import type { FactureEntrante } from "@/domain/facture-entrante";
import type {
  FormatElectronique,
  ParametresFacturationElectronique,
} from "@/domain/facturation-electronique";

type Panne = "error" | "string" | "null";

export class FacturationElectroniqueRepositoryMemoire
  implements FacturationElectroniqueRepository
{
  parametres = new Map<string, ParametresFacturationElectronique>();
  entrantes: FactureEntrante[] = [];
  emissions: EmissionElectroniqueData[] = [];
  factureConservee: Facture | null = null;
  panneProchaineEmission: Panne | null = null;

  async enregistrerEmission(
    data: EmissionElectroniqueData,
  ): Promise<Facture | null> {
    this.emissions.push(data);
    if (this.panneProchaineEmission && data.statut === "emise") {
      const panne = this.panneProchaineEmission;
      this.panneProchaineEmission = null;
      if (panne === "error") throw new Error("panne d'émission");
      if (panne === "string") throw "panne brute";
      return null;
    }
    if (!this.factureConservee) return null;
    return {
      ...this.factureConservee,
      statutElectronique: data.statut,
      formatElectronique: data.format,
      fichierElectronique: data.fichier,
      electroniqueTentatives: (this.factureConservee.electroniqueTentatives ?? 0) + 1,
      electroniqueDerniereErreur: data.erreur,
      electroniqueEmiseLe: data.emiseLe,
    };
  }

  async trouverParametres(
    tenantId: string,
  ): Promise<ParametresFacturationElectronique | null> {
    return this.parametres.get(tenantId) ?? null;
  }

  async enregistrerParametres(
    params: ParametresFacturationElectronique,
  ): Promise<ParametresFacturationElectronique> {
    this.parametres.set(params.tenantId, params);
    return params;
  }

  async trouverEntranteParEmpreinte(
    tenantId: string,
    empreinte: string,
  ): Promise<FactureEntrante | null> {
    return (
      this.entrantes.find(
        (entrante) =>
          entrante.tenantId === tenantId && entrante.empreinte === empreinte,
      ) ?? null
    );
  }

  async trouverEntrante(
    tenantId: string,
    id: string,
  ): Promise<FactureEntrante | null> {
    return (
      this.entrantes.find(
        (entrante) => entrante.tenantId === tenantId && entrante.id === id,
      ) ?? null
    );
  }

  async creerEntrante(data: CreerFactureEntranteData): Promise<FactureEntrante> {
    const maintenant = new Date();
    const entrante: FactureEntrante = {
      id: crypto.randomUUID(),
      tenantId: data.tenantId,
      empreinte: data.empreinte,
      format: data.format as FormatElectronique,
      numero: data.numero,
      fournisseurNom: data.fournisseurNom,
      dateEmission: data.dateEmission,
      montantHtCentimes: data.montantHtCentimes,
      tvaCentimes: data.tvaCentimes,
      montantTtcCentimes: data.montantTtcCentimes,
      devise: "EUR",
      statut: "a_rapprocher",
      depenseId: null,
      rapprocheeLe: null,
      contenuXml: data.contenuXml,
      createdAt: maintenant,
      updatedAt: maintenant,
    };
    this.entrantes.push(entrante);
    return entrante;
  }

  async listerEntrantes(tenantId: string): Promise<FactureEntrante[]> {
    return this.entrantes.filter((entrante) => entrante.tenantId === tenantId);
  }

  async rapprocherEntrante(
    tenantId: string,
    id: string,
    depenseId: string,
  ): Promise<FactureEntrante | null> {
    const entrante = await this.trouverEntrante(tenantId, id);
    if (!entrante) return null;
    entrante.statut = "rapprochee";
    entrante.depenseId = depenseId;
    entrante.rapprocheeLe = new Date();
    entrante.updatedAt = new Date();
    return entrante;
  }
}
