import { describe, expect, it } from "vitest";
import { ImporterAnnonce } from "@/application/use-cases/importer-annonce";
import type {
  AnnonceImportee,
  CreerImportAnnonceData,
  ImportAnnonceRepository,
} from "@/application/ports/import-annonce-repository";
import { ErreurMetier } from "@/domain/erreurs";
import { LogementRepositoryMemoire } from "../helpers/logement-repository-memoire";

const TENANT = "tenant-1";

class ImportAnnonceRepositoryMemoire implements ImportAnnonceRepository {
  readonly rows: AnnonceImportee[] = [];

  async trouverParId(
    tenantId: string,
    importId: string,
  ): Promise<AnnonceImportee | null> {
    return (
      this.rows.find((r) => r.tenantId === tenantId && r.id === importId) ??
      null
    );
  }

  async trouverParUrl(
    tenantId: string,
    urlSource: string,
  ): Promise<AnnonceImportee | null> {
    return (
      this.rows.find(
        (r) => r.tenantId === tenantId && r.urlSource === urlSource,
      ) ?? null
    );
  }

  async creer(data: CreerImportAnnonceData): Promise<AnnonceImportee> {
    const row: AnnonceImportee = {
      id: crypto.randomUUID(),
      tenantId: data.tenantId,
      urlSource: data.urlSource,
      statut: "brouillon",
      donnees: data.donnees,
      logementId: null,
      createdAt: new Date(),
    };
    this.rows.push(row);
    return row;
  }

  async mettreAJourBrouillon(
    tenantId: string,
    importId: string,
    donnees: Record<string, unknown>,
  ): Promise<AnnonceImportee> {
    const row = await this.trouverParId(tenantId, importId);
    if (!row) throw new Error("introuvable");
    row.donnees = donnees;
    return row;
  }

  async marquerValide(
    tenantId: string,
    importId: string,
    logementId: string,
  ): Promise<AnnonceImportee> {
    const row = await this.trouverParId(tenantId, importId);
    if (!row) throw new Error("introuvable");
    row.statut = "valide";
    row.logementId = logementId;
    return row;
  }
}

function construire(lecteur?: { lire(url: string): Promise<string | null> }) {
  const imports = new ImportAnnonceRepositoryMemoire();
  const logements = new LogementRepositoryMemoire();
  return {
    imports,
    logements,
    useCase: new ImporterAnnonce(imports, logements, lecteur),
  };
}

describe("ImporterAnnonce", () => {
  it("prévisualise un texte collé sans écrire de logement", async () => {
    const { useCase, logements } = construire();
    const resultat = await useCase.previsualiser({
      tenantId: TENANT,
      contenu: "Villa des Algues\nMaison face à la mer avec wifi et parking.",
    });

    expect(resultat.brouillon.titre).toBe("Villa des Algues");
    expect(resultat.repris).toBe(false);
    expect(await logements.listerParTenant(TENANT)).toHaveLength(0);
  });

  it("refuse un lien Airbnb avec un code explicite", async () => {
    const { useCase } = construire();
    await expect(
      useCase.previsualiser({
        tenantId: TENANT,
        url: "https://www.airbnb.fr/rooms/123",
      }),
    ).rejects.toMatchObject({ code: "IMPORT_NON_AUTORISE" });
  });

  it("lit un lien autorisé via le lecteur", async () => {
    const { useCase } = constructeurAvecLecteur(
      "https://mon-site.fr/annonce",
      "Studio Gare\nPetit studio proche de la gare.",
    );
    const resultat = await useCase.previsualiser({
      tenantId: TENANT,
      url: "https://mon-site.fr/annonce",
    });
    expect(resultat.brouillon.titre).toBe("Studio Gare");
    expect(resultat.brouillon.source).toBe("site");
  });

  it("reprend le brouillon existant pour la même URL", async () => {
    const { useCase, imports } = construire();
    const url = "https://mon-site.fr/annonce";
    const premier = await useCase.previsualiser({
      tenantId: TENANT,
      url,
      contenu: "Studio Gare\nPetit studio.",
    });
    const second = await useCase.previsualiser({
      tenantId: TENANT,
      url,
      contenu: "Studio Gare rénové\nPetit studio rénové.",
    });
    expect(second.importId).toBe(premier.importId);
    expect(second.repris).toBe(true);
    expect(imports.rows).toHaveLength(1);
  });

  it("confirme en créant le logement puis reste idempotent", async () => {
    const { useCase, logements } = construire();
    const { importId } = await useCase.previsualiser({
      tenantId: TENANT,
      contenu: "Villa des Algues\nMaison avec jardin.",
    });

    const premier = await useCase.confirmer({ tenantId: TENANT, importId });
    expect(premier.dejaValide).toBe(false);
    expect(premier.logement.nom).toBe("Villa des Algues");
    expect(premier.logement.code).toBe("villa-des-algues");
    expect(premier.logement.publication).toBe("brouillon");

    const second = await useCase.confirmer({ tenantId: TENANT, importId });
    expect(second.dejaValide).toBe(true);
    expect(second.logement.id).toBe(premier.logement.id);
    expect(await logements.listerParTenant(TENANT)).toHaveLength(1);
  });

  it("refuse de réimporter une annonce déjà validée", async () => {
    const { useCase } = construire();
    const url = "https://mon-site.fr/annonce";
    const { importId } = await useCase.previsualiser({
      tenantId: TENANT,
      url,
      contenu: "Studio Gare\nPetit studio.",
    });
    await useCase.confirmer({ tenantId: TENANT, importId });

    await expect(
      useCase.previsualiser({
        tenantId: TENANT,
        url,
        contenu: "Studio Gare\nPetit studio.",
      }),
    ).rejects.toMatchObject({ code: "IMPORT_DOUBLON" });
  });

  it("refuse un contenu vide", async () => {
    const { useCase } = construire();
    await expect(
      useCase.previsualiser({ tenantId: TENANT, contenu: "   " }),
    ).rejects.toBeInstanceOf(ErreurMetier);
  });
});

function constructeurAvecLecteur(url: string, contenu: string) {
  return construire({
    async lire(cible: string) {
      return cible === url ? contenu : null;
    },
  });
}

describe("ImporterAnnonce — bords de lecture et de confirmation", () => {
  it("refuse un import inconnu et une confirmation sans nom", async () => {
    const { imports, useCase } = construire();
    await expect(
      useCase.confirmer({ tenantId: TENANT, importId: "absent" }),
    ).rejects.toThrow("n'existe pas");

    imports.rows.push({
      id: "import-vide",
      tenantId: TENANT,
      urlSource: null,
      statut: "brouillon",
      donnees: {},
      logementId: null,
      createdAt: new Date(),
    });
    await expect(
      useCase.confirmer({ tenantId: TENANT, importId: "import-vide" }),
    ).rejects.toThrow("Donnez un nom");
  });

  it("refuse un lien muet et un texte sans titre ni description", async () => {
    const muet = construire({ async lire() { return null; } });
    await expect(
      muet.useCase.previsualiser({
        tenantId: TENANT,
        url: "https://exemple.fr/annonce",
      }),
    ).rejects.toThrow("contenu lisible");

    const { useCase } = construire();
    await expect(
      useCase.previsualiser({ tenantId: TENANT, contenu: "a" }),
    ).rejects.toThrow("Aucun titre ni description");
  });

  it("recrée le logement disparu d'un import déjà validé", async () => {
    const { imports, useCase } = construire();
    imports.rows.push({
      id: "import-valide",
      tenantId: TENANT,
      urlSource: null,
      statut: "valide",
      donnees: { titre: "Villa Océan" },
      logementId: "logement-disparu",
      createdAt: new Date(),
    });
    const resultat = await useCase.confirmer({
      tenantId: TENANT,
      importId: "import-valide",
      nom: "Villa Océan",
    });
    expect(resultat.dejaValide).toBe(false);
  });
});

describe("ImporterAnnonce — données de brouillon partielles", () => {
  it("filtre les tableaux non textuels d'un brouillon stocké", async () => {
    const { imports, useCase } = construire();
    imports.rows.push({
      id: "import-tableaux",
      tenantId: TENANT,
      urlSource: null,
      statut: "brouillon",
      donnees: {
        titre: "Villa Océan",
        equipements: ["wifi", 3],
        photos: ["https://exemple.fr/p.jpg", 4],
        champsManquants: ["photos", 5],
      },
      logementId: null,
      createdAt: new Date(),
    });
    const resultat = await useCase.confirmer({
      tenantId: TENANT,
      importId: "import-tableaux",
      nom: "Villa Océan",
    });
    expect(resultat.logement.nom).toBe("Villa Océan");
  });
});
