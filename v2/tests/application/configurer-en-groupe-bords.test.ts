import { describe, expect, it } from "vitest";
import type {
  ConfigurationGroupeeRepository,
  EnteteVersionConfig,
  ModificationConfig,
  VersionConfig,
} from "@/application/ports/configuration-groupee-repository";
import { ConfigurerEnGroupe } from "@/application/use-cases/configurer-en-groupe";
import type { LogementReglages } from "@/domain/configuration-groupee";
import { courriel, TENANT } from "../helpers/identifiants-bords";

class ConfigMemoire implements ConfigurationGroupeeRepository {
  logements: LogementReglages[] = [];
  versions: VersionConfig[] = [];

  async listerLogements() {
    return this.logements.map((logement) => ({ ...logement }));
  }

  async appliquer(
    _tenantId: string,
    modifications: readonly ModificationConfig[],
    entete: EnteteVersionConfig,
  ) {
    for (const modification of modifications) {
      const logement = this.logements.find(
        (entree) => entree.logementId === modification.logementId,
      );
      if (logement) Object.assign(logement, modification.valeurs);
    }
    const version: VersionConfig = {
      id: crypto.randomUUID(),
      ref: entete.ref,
      action: entete.action,
      auteurEmail: entete.auteurEmail,
      lignes: entete.lignes,
      createdAt: new Date(),
    };
    this.versions.push(version);
    return version;
  }

  async listerVersions() {
    return [...this.versions].reverse();
  }

  async trouverVersion(_tenantId: string, id: string) {
    return this.versions.find((version) => version.id === id) ?? null;
  }
}

function preparer() {
  const repo = new ConfigMemoire();
  repo.logements = [
    {
      logementId: "log-1",
      nom: "Studio mer",
      bufferJours: 0,
      cutoffJours: 0,
      strategiePrix: "equilibre",
    },
    {
      logementId: "log-2",
      nom: "Maison cour",
      bufferJours: 2,
      cutoffJours: 3,
      strategiePrix: "revenu",
    },
  ];
  return { repo, configurer: new ConfigurerEnGroupe(repo) };
}

const acteurEmail = courriel("acteur");

describe("ConfigurerEnGroupe — bords", () => {
  it("refuse de restaurer une version introuvable", async () => {
    const { configurer } = preparer();
    await expect(
      configurer.restaurer({
        tenantId: TENANT,
        versionId: "version-inconnue",
        acteurEmail,
      }),
    ).rejects.toMatchObject({ code: "CONFIGURATION_INVALIDE" });
  });

  it("refuse de restaurer une version dont aucun logement n'existe encore", async () => {
    const { repo, configurer } = preparer();
    const application = await configurer.appliquer({
      tenantId: TENANT,
      logementIds: ["log-1"],
      bufferJours: 5,
      acteurEmail,
    });
    // Le logement visé par la version disparaît entre-temps.
    repo.logements = repo.logements.filter(
      (logement) => logement.logementId !== "log-1",
    );
    await expect(
      configurer.restaurer({
        tenantId: TENANT,
        versionId: application.version!.id,
        acteurEmail,
      }),
    ).rejects.toMatchObject({ code: "CONFIGURATION_INVALIDE" });
  });

  it("restaure uniquement les logements de la version toujours présents", async () => {
    const { repo, configurer } = preparer();
    const application = await configurer.appliquer({
      tenantId: TENANT,
      logementIds: ["log-1", "log-2"],
      bufferJours: 4,
      acteurEmail,
    });
    repo.logements = repo.logements.filter(
      (logement) => logement.logementId !== "log-2",
    );

    const restauration = await configurer.restaurer({
      tenantId: TENANT,
      versionId: application.version!.id,
      acteurEmail,
    });
    expect(restauration.lignes).toHaveLength(1);
    expect(restauration.lignes[0]!.logementId).toBe("log-1");
    expect(repo.logements[0]!.bufferJours).toBe(0);
  });

  it("refuse un logement sélectionné introuvable", async () => {
    const { configurer } = preparer();
    await expect(
      configurer.previsualiser({
        tenantId: TENANT,
        logementIds: ["log-1", "log-fantome"],
        bufferJours: 1,
      }),
    ).rejects.toMatchObject({ code: "CONFIGURATION_INVALIDE" });
  });
});
