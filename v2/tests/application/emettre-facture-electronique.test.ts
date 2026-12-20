import { describe, expect, it } from "vitest";
import { EmettreFactureElectronique } from "@/application/use-cases/emettre-facture-electronique";
import type { Facture } from "@/domain/facture";
import { FacturationElectroniqueRepositoryMemoire } from "../helpers/facturation-electronique-repository-memoire";
import { FactureRepositoryMemoire } from "../helpers/facture-repository-memoire";
import { LogementRepositoryMemoire } from "../helpers/logement-repository-memoire";
import { ParametresFiscauxRepositoryMemoire } from "../helpers/parametres-fiscaux-repository-memoire";
import { TenantRepositoryMemoire } from "../helpers/tenant-repository-memoire";

const TENANT = "t1";

async function preparer(options?: {
  statut?: Facture["statut"];
  statutElectronique?: Facture["statutElectronique"];
}) {
  const factures = new FactureRepositoryMemoire();
  const facture = await factures.creer({
    tenantId: TENANT,
    logementId: "log-1",
    numero: "FAC-2026-0001",
    clientNom: "Client Test",
    dateEmission: "2026-12-01",
    montantHtCentimes: 84_000,
    tvaCentimes: 8_400,
    taxeSejourCentimes: 1_400,
    montantTtcCentimes: 93_800,
    statut: options?.statut ?? "emise",
    lignes: [
      {
        designation: "Séjour",
        quantite: 7,
        prixUnitaireCentimes: 12_000,
        totalCentimes: 84_000,
      },
    ],
  });
  if (options?.statutElectronique) {
    facture.statutElectronique = options.statutElectronique;
  }
  const electronique = new FacturationElectroniqueRepositoryMemoire();
  electronique.factureConservee = facture;
  const logements = new LogementRepositoryMemoire();
  const tenants = new TenantRepositoryMemoire();
  const fiscal = new ParametresFiscauxRepositoryMemoire();
  const cas = new EmettreFactureElectronique(
    factures,
    electronique,
    logements,
    tenants,
    fiscal,
  );
  return { facture, factures, electronique, logements, tenants, fiscal, cas };
}

describe("émettre une facture au format électronique (FR-013)", () => {
  it("émet en Factur-X par défaut avec un contexte minimal", async () => {
    const { facture, electronique, cas } = await preparer();
    const resultat = await cas.executer({
      tenantId: TENANT,
      factureId: facture.id,
    });
    expect(resultat.statutElectronique).toBe("emise");
    expect(resultat.formatElectronique).toBe("factur-x");
    expect(electronique.emissions).toHaveLength(1);
    const emission = electronique.emissions[0]!;
    expect(emission.statut).toBe("emise");
    expect(emission.format).toBe("factur-x");
    expect(emission.fichier).toContain("CrossIndustryInvoice");
    expect(emission.fichier).toContain("<ram:Name>LCD Parc</ram:Name>");
    expect(emission.erreur).toBeNull();
    expect(emission.emiseLe).toBeInstanceOf(Date);
  });

  it("émet en UBL pour un tenant étranger et rejoue un échec antérieur", async () => {
    const { facture, electronique, logements, tenants, fiscal, cas } =
      await preparer({ statut: "payee", statutElectronique: "echec" });
    tenants.ajouter({
      id: TENANT,
      slug: "de",
      nom: "Location DE",
      nature: "nom_propre",
      regime: "micro_bic_non_classe",
      tva: "non",
      siren: "123456789",
      adresse: null,
      mentionsLegales: "Mentions tenant",
      statut: "actif",
      ventesSuspendues: false,
      ventesSuspenduesMotif: null,
      ventesSuspenduesLe: null,
      lectureSeule: false,
      createdAt: new Date("2026-01-01T00:00:00Z"),
      updatedAt: new Date("2026-01-01T00:00:00Z"),
    });
    const logement = await logements.creer({
      tenantId: TENANT,
      code: "log-1",
      nom: "Logement 1",
      adresse: "Rue X",
    });
    facture.logementId = logement.id;
    await fiscal.enregistrer({
      tenantId: TENANT,
      tauxTvaBp: 1_900,
      taxeSejourNuitPersonneCentimes: 0,
      taxeSejourPlafondCentimes: null,
      prefixeFacture: "FAC",
      mentionsLegales: null,
    });
    await electronique.enregistrerParametres({
      tenantId: TENANT,
      pays: "DE",
      formats: ["ubl", "cii"],
    });
    const resultat = await cas.executer({
      tenantId: TENANT,
      factureId: facture.id,
      mediation: "Médiation CM2C",
    });
    expect(resultat.formatElectronique).toBe("ubl");
    const fichier = electronique.emissions[0]!.fichier!;
    expect(fichier).toContain("urn:oasis:names:specification:ubl");
    expect(fichier).toContain("<cbc:StreetName>Rue X</cbc:StreetName>");
    expect(fichier).toContain("<cbc:IdentificationCode>DE</cbc:IdentificationCode>");
    expect(fichier).toContain("<cbc:CompanyID>123456789</cbc:CompanyID>");
  });

  it("émet en CII avec les mentions fiscales et l'adresse du tenant", async () => {
    const { facture, electronique, tenants, fiscal, cas } = await preparer();
    tenants.ajouter({
      id: TENANT,
      slug: "lcd",
      nom: "Parc",
      nature: "nom_propre",
      regime: "micro_bic_non_classe",
      tva: "non",
      siren: null,
      adresse: "10 avenue Paris",
      mentionsLegales: null,
      statut: "actif",
      ventesSuspendues: false,
      ventesSuspenduesMotif: null,
      ventesSuspenduesLe: null,
      lectureSeule: false,
      createdAt: new Date("2026-01-01T00:00:00Z"),
      updatedAt: new Date("2026-01-01T00:00:00Z"),
    });
    await fiscal.enregistrer({
      tenantId: TENANT,
      tauxTvaBp: 1_000,
      taxeSejourNuitPersonneCentimes: 0,
      taxeSejourPlafondCentimes: null,
      prefixeFacture: "FAC",
      mentionsLegales: "TVA non applicable",
    });
    await electronique.enregistrerParametres({
      tenantId: TENANT,
      pays: "FR",
      formats: ["cii"],
    });
    const resultat = await cas.executer({
      tenantId: TENANT,
      factureId: facture.id,
    });
    expect(resultat.formatElectronique).toBe("cii");
    const fichier = electronique.emissions[0]!.fichier!;
    expect(fichier).toContain("CrossIndustryInvoice");
    expect(fichier).toContain("10 avenue Paris");
    expect(fichier).toContain("TVA non applicable");
  });

  it("refuse une facture introuvable, non émise ou déjà émise", async () => {
    const { facture, cas } = await preparer();
    await expect(
      cas.executer({ tenantId: TENANT, factureId: "absente" }),
    ).rejects.toMatchObject({ code: "FACTURE_INTROUVABLE" });

    const brouillon = await preparer({ statut: "brouillon" });
    await expect(
      brouillon.cas.executer({ tenantId: TENANT, factureId: brouillon.facture.id }),
    ).rejects.toMatchObject({ code: "FACTURE_NON_EMISSIBLE" });

    facture.statutElectronique = "emise";
    await expect(
      cas.executer({ tenantId: TENANT, factureId: facture.id }),
    ).rejects.toMatchObject({ code: "TRANSITION_ELECTRONIQUE_INVALIDE" });
  });

  it("enregistre l'échec puis réussit au rejeu", async () => {
    const { facture, electronique, cas } = await preparer();
    electronique.panneProchaineEmission = "error";
    await expect(
      cas.executer({ tenantId: TENANT, factureId: facture.id }),
    ).rejects.toMatchObject({ code: "EMISSION_ELECTRONIQUE_ECHEC" });
    expect(electronique.emissions.map((e) => e.statut)).toEqual(["emise", "echec"]);
    expect(electronique.emissions[1]!.erreur).toBe("panne d'émission");
    expect(electronique.emissions[1]!.fichier).toBeNull();

    const rejeu = await cas.executer({ tenantId: TENANT, factureId: facture.id });
    expect(rejeu.statutElectronique).toBe("emise");
    expect(electronique.emissions.map((e) => e.statut)).toEqual([
      "emise",
      "echec",
      "emise",
    ]);
  });

  it("enregistre l'échec quand l'écriture ne retourne aucune facture", async () => {
    const { facture, electronique, cas } = await preparer();
    electronique.panneProchaineEmission = "null";
    await expect(
      cas.executer({ tenantId: TENANT, factureId: facture.id }),
    ).rejects.toThrow("Facture introuvable à l'enregistrement.");
    expect(electronique.emissions[1]!.statut).toBe("echec");
  });

  it("gère une panne qui n'est pas une Error", async () => {
    const { facture, electronique, cas } = await preparer();
    electronique.panneProchaineEmission = "string";
    await expect(
      cas.executer({ tenantId: TENANT, factureId: facture.id }),
    ).rejects.toMatchObject({ code: "EMISSION_ELECTRONIQUE_ECHEC" });
    expect(electronique.emissions[1]!.erreur).toBe("panne brute");
  });
});
