import { ErreurMetier } from "@/domain/erreurs";
import { parametresFiscauxParDefaut } from "@/domain/fiscal";
import type { Facture } from "@/domain/facture";
import {
  choisirFormatActif,
  parametresFacturationParDefaut,
  transitionElectroniqueValide,
  type FormatElectronique,
  type StatutElectronique,
} from "@/domain/facturation-electronique";
import { genererFacturXXml, type FacturXOptions } from "@/domain/factur-x";
import { genererUblXml } from "@/domain/ubl";
import type { FacturationElectroniqueRepository } from "../ports/facturation-electronique-repository";
import type { FactureRepository } from "../ports/facture-repository";
import type { LogementRepository } from "../ports/logement-repository";
import type { ParametresFiscauxRepository } from "../ports/parametres-fiscaux-repository";
import type { TenantRepository } from "../ports/tenant-repository";

export interface EmettreFactureElectroniqueInput {
  tenantId: string;
  factureId: string;
  /** Mention de médiation déjà formatée par la route (variables d'env). */
  mediation?: string | null;
}

function produireFichier(
  format: FormatElectronique,
  facture: Facture,
  options: FacturXOptions,
): string {
  if (format === "ubl") return genererUblXml(facture, options);
  return genererFacturXXml(facture, options);
}

/**
 * Émission électronique d'une facture depuis le SaaS, sans plateforme agréée
 * externe (spec 011, FR-013). Le fichier produit (Factur-X/CII ou UBL selon
 * les formats actifs du tenant) est stocké sur la facture, le statut de cycle
 * est mis à jour et la piste d'audit est écrite par la route. Un échec laisse
 * le statut `echec` et l'erreur ; la même opération rejoue l'émission.
 */
export class EmettreFactureElectronique {
  constructor(
    private readonly factures: FactureRepository,
    private readonly electronique: FacturationElectroniqueRepository,
    private readonly logements: LogementRepository,
    private readonly tenants: TenantRepository,
    private readonly fiscal: ParametresFiscauxRepository,
  ) {}

  async executer(input: EmettreFactureElectroniqueInput): Promise<Facture> {
    const facture = await this.factures.trouver(
      input.tenantId,
      input.factureId,
    );
    if (!facture) {
      throw new ErreurMetier("FACTURE_INTROUVABLE", "Facture introuvable.");
    }
    if (facture.statut !== "emise" && facture.statut !== "payee") {
      throw new ErreurMetier(
        "FACTURE_NON_EMISSIBLE",
        "Seule une facture émise ou payée peut être émise au format électronique.",
      );
    }
    const statutActuel: StatutElectronique =
      facture.statutElectronique ?? "non_emise";
    if (!transitionElectroniqueValide(statutActuel, "emise")) {
      throw new ErreurMetier(
        "TRANSITION_ELECTRONIQUE_INVALIDE",
        `La facture est déjà au statut électronique « ${statutActuel} ».`,
      );
    }

    const parametres =
      (await this.electronique.trouverParametres(input.tenantId)) ??
      parametresFacturationParDefaut(input.tenantId);
    const format = choisirFormatActif({
      pays: parametres.pays,
      formats: parametres.formats,
    });
    const [logement, tenant, fiscal] = await Promise.all([
      this.logements.trouverParId(input.tenantId, facture.logementId),
      this.tenants.trouver(input.tenantId),
      this.fiscal.trouver(input.tenantId),
    ]);
    const fiscalEffectif = fiscal ?? parametresFiscauxParDefaut(input.tenantId);
    const options: FacturXOptions = {
      vendeurNom: tenant?.nom ?? "LCD Parc",
      vendeurAdresse: tenant?.adresse ?? logement?.adresse ?? null,
      vendeurSiren: tenant?.siren ?? null,
      pays: parametres.pays,
      tauxTvaBp: fiscalEffectif.tauxTvaBp,
      mentionsLegales:
        fiscalEffectif.mentionsLegales ?? tenant?.mentionsLegales ?? null,
      mediation: input.mediation ?? null,
    };

    try {
      const fichier = produireFichier(format, facture, options);
      const enregistree = await this.electronique.enregistrerEmission({
        tenantId: input.tenantId,
        factureId: facture.id,
        statut: "emise",
        format,
        fichier,
        erreur: null,
        emiseLe: new Date(),
      });
      if (!enregistree) {
        throw new Error("Facture introuvable à l'enregistrement.");
      }
      return enregistree;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await this.electronique.enregistrerEmission({
        tenantId: input.tenantId,
        factureId: facture.id,
        statut: "echec",
        format,
        fichier: null,
        erreur: message.slice(0, 500),
        emiseLe: null,
      });
      throw new ErreurMetier(
        "EMISSION_ELECTRONIQUE_ECHEC",
        `Émission électronique en échec : ${message}`,
      );
    }
  }
}
