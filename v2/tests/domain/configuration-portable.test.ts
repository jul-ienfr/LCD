import { describe, expect, it } from "vitest";
import {
  calculerDiff,
  diffSansEffet,
  FORMAT_CONFIGURATION,
  nomFichierConfiguration,
  OPTIONS_IMPORT_DEFAUT,
  validerConfiguration,
  VERSION_CONFIGURATION,
  type ConfigurationPortable,
  type EtatCible,
} from "@/domain/configuration-portable";

/**
 * Configuration portable d'un espace (spec 006, FR-059).
 *
 * L'export doit être réimportable ailleurs : pas d'identifiant de base, pas de
 * donnée personnelle, validation avant écriture, diff avant confirmation. Ces
 * tests portent sur les règles pures, sans base ni HTTP, et couvrent chaque
 * branche de la validation et du diff (seuil de couverture 100 %).
 */

function fichierValide(
  surcharge: Partial<ConfigurationPortable> = {},
): ConfigurationPortable {
  return {
    format: FORMAT_CONFIGURATION,
    version: VERSION_CONFIGURATION,
    exporteLe: "2026-12-01T10:00:00.000Z",
    source: { slug: "lcd", nom: "LCD" },
    fiscal: {
      tauxTvaBp: 1_000,
      taxeSejourNuitPersonneCentimes: 150,
      taxeSejourPlafondCentimes: 420,
      prefixeFacture: "FAC",
      mentionsLegales: null,
    },
    zones: [{ nom: "Centre", couleur: "#2563eb", description: null }],
    logements: [
      {
        code: "LOG-001",
        nom: "Studio Bastille",
        bufferJours: 1,
        cutoffJours: 2,
        strategiePrix: "equilibre",
        guideLangueDefaut: "fr",
        zone: "Centre",
      },
    ],
    reglages: {},
    modules: {},
    ...surcharge,
  };
}

/** Racine minimale valide, pour ne tester qu'un bloc à la fois. */
const base = {
  format: FORMAT_CONFIGURATION,
  version: 1,
  fiscal: null,
  zones: [],
  logements: [],
  reglages: {},
  modules: {},
};

function cibleVide(): EtatCible {
  return { logements: {}, zones: [], fiscal: null, modules: {} };
}

describe("format et validation du fichier (FR-059)", () => {
  it("accepte un fichier produit par l'export", () => {
    const resultat = validerConfiguration(fichierValide());
    expect(resultat.ok).toBe(true);
    expect(resultat.erreurs).toEqual([]);
    expect(resultat.valeur?.logements).toHaveLength(1);
  });

  it("accepte le JSON brut, comme un fichier téléversé", () => {
    const resultat = validerConfiguration(JSON.stringify(fichierValide()));
    expect(resultat.ok).toBe(true);
  });

  it("refuse un JSON invalide ou un format étranger", () => {
    expect(validerConfiguration("{ pas du json").erreurs[0]).toMatch(/JSON valide/);
    expect(
      validerConfiguration({ format: "autre-chose", version: 1 }).erreurs,
    ).toContainEqual(expect.stringContaining("n’est pas une configuration LCD"));
  });

  it("refuse un fichier produit par une version plus récente", () => {
    const resultat = validerConfiguration({
      ...fichierValide(),
      version: VERSION_CONFIGURATION + 1,
    });
    expect(resultat.ok).toBe(false);
    expect(resultat.erreurs.join(" ")).toMatch(/plus récente/);
  });

  it("refuse une valeur hors bornes sans rien appliquer à moitié", () => {
    const resultat = validerConfiguration(
      fichierValide({
        logements: [
          {
            code: "LOG-001",
            nom: "Studio",
            bufferJours: 9,
            cutoffJours: 2,
            strategiePrix: "equilibre",
            guideLangueDefaut: "fr",
            zone: null,
          },
        ],
      }),
    );
    expect(resultat.ok).toBe(false);
    expect(resultat.valeur).toBeNull();
    expect(resultat.erreurs.join(" ")).toMatch(/bufferJours/);
  });

  it("refuse une stratégie de prix inconnue", () => {
    const resultat = validerConfiguration(
      fichierValide({
        logements: [
          {
            code: "LOG-001",
            nom: "Studio",
            bufferJours: 1,
            cutoffJours: 2,
            strategiePrix: "agressif",
            guideLangueDefaut: "fr",
            zone: null,
          },
        ],
      }),
    );
    expect(resultat.ok).toBe(false);
    expect(resultat.erreurs.join(" ")).toMatch(/strategiePrix/);
  });

  it("refuse un code de logement qui n'est pas un identifiant stable", () => {
    const resultat = validerConfiguration(
      fichierValide({
        logements: [
          {
            code: "studio bastille",
            nom: "Studio",
            bufferJours: 1,
            cutoffJours: 2,
            strategiePrix: "equilibre",
            guideLangueDefaut: "fr",
            zone: null,
          },
        ],
      }),
    );
    expect(resultat.ok).toBe(false);
    expect(resultat.erreurs.join(" ")).toMatch(/code/);
  });

  it("refuse un logement rattaché à une zone absente du fichier", () => {
    const resultat = validerConfiguration(
      fichierValide({
        logements: [
          {
            code: "LOG-001",
            nom: "Studio",
            bufferJours: 1,
            cutoffJours: 2,
            strategiePrix: "equilibre",
            guideLangueDefaut: "fr",
            zone: "Ailleurs",
          },
        ],
      }),
    );
    expect(resultat.ok).toBe(false);
    expect(resultat.erreurs.join(" ")).toMatch(/Ailleurs/);
  });

  it("dédoublonne les codes et zones en avertissant, sans bloquer", () => {
    const resultat = validerConfiguration(
      fichierValide({
        logements: [
          {
            code: "LOG-001",
            nom: "A",
            bufferJours: 1,
            cutoffJours: 2,
            strategiePrix: "equilibre",
            guideLangueDefaut: "fr",
            zone: "Centre",
          },
          {
            code: "LOG-001",
            nom: "B",
            bufferJours: 1,
            cutoffJours: 2,
            strategiePrix: "equilibre",
            guideLangueDefaut: "fr",
            zone: "Centre",
          },
        ],
      }),
    );
    expect(resultat.ok).toBe(true);
    expect(resultat.valeur?.logements).toHaveLength(1);
    expect(resultat.avertissements.join(" ")).toMatch(/en double/);
  });

  it("accepte un fichier sans bloc fiscal ni logement", () => {
    const resultat = validerConfiguration(
      fichierValide({ fiscal: null, logements: [], zones: [] }),
    );
    expect(resultat.ok).toBe(true);
    expect(resultat.valeur?.fiscal).toBeNull();
  });
});

describe("validation : champs informatifs et racine (FR-059)", () => {
  it("accepte un fichier sans source, sans espaces, sans exporteLe", () => {
    const resultat = validerConfiguration(base);
    expect(resultat.ok).toBe(true);
    expect(resultat.valeur?.source).toBeNull();
    expect(resultat.valeur?.espaces).toBeUndefined();
    expect(resultat.valeur?.exporteLe).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("normalise un source partiel et un bloc espaces partiel", () => {
    const resultat = validerConfiguration({
      ...base,
      exporteLe: "2026-01-01T00:00:00.000Z",
      source: { slug: "", nom: 42 },
      espaces: { nature: "societe" },
    });
    expect(resultat.valeur?.source).toEqual({ slug: "", nom: "" });
    expect(resultat.valeur?.espaces).toEqual({
      nature: "societe",
      regime: undefined,
      tva: undefined,
    });
  });

  it("refuse un fichier qui n'est pas un objet", () => {
    expect(validerConfiguration("[1,2]").erreurs[0]).toMatch(/objet JSON/);
    expect(validerConfiguration(42).erreurs[0]).toMatch(/objet JSON/);
  });

  it("refuse une version non entière, absente ou hors bornes", () => {
    expect(
      validerConfiguration({ format: FORMAT_CONFIGURATION, version: 1.5 }).erreurs,
    ).toContainEqual(expect.stringContaining("Version"));
    expect(
      validerConfiguration({ format: FORMAT_CONFIGURATION }).erreurs,
    ).toContainEqual(expect.stringContaining("Version"));
    expect(
      validerConfiguration({ format: FORMAT_CONFIGURATION, version: 0 }).erreurs,
    ).toContainEqual(expect.stringContaining("Version"));
  });
});

describe("validation : fiscalité (FR-059)", () => {
  it("refuse un bloc fiscal qui n'est pas un objet", () => {
    const resultat = validerConfiguration({ ...base, fiscal: "oui" });
    expect(resultat.erreurs).toContainEqual(expect.stringContaining("fiscal"));
  });

  it("refuse un taux, une taxe ou un plafond hors bornes", () => {
    const resultat = validerConfiguration({
      ...base,
      fiscal: {
        tauxTvaBp: 10_001,
        taxeSejourNuitPersonneCentimes: -1,
        taxeSejourPlafondCentimes: 20_000_000,
        prefixeFacture: "FAC",
      },
    });
    expect(resultat.erreurs.join(" ")).toMatch(/tauxTvaBp/);
    expect(resultat.erreurs.join(" ")).toMatch(/taxeSejourNuitPersonneCentimes/);
    expect(resultat.erreurs.join(" ")).toMatch(/taxeSejourPlafondCentimes/);
  });

  it("refuse un préfixe de facture invalide", () => {
    const resultat = validerConfiguration({
      ...base,
      fiscal: {
        tauxTvaBp: 1_000,
        taxeSejourNuitPersonneCentimes: 0,
        taxeSejourPlafondCentimes: null,
        prefixeFacture: "fac-1",
      },
    });
    expect(resultat.erreurs.join(" ")).toMatch(/prefixeFacture/);
  });

  it("accepte un plafond absent et refuse des mentions trop longues", () => {
    const resultat = validerConfiguration({
      ...base,
      fiscal: {
        tauxTvaBp: 0,
        taxeSejourNuitPersonneCentimes: 0,
        prefixeFacture: "AB",
        mentionsLegales: "x".repeat(4_001),
      },
    });
    expect(resultat.ok).toBe(true);
    expect(resultat.valeur?.fiscal?.taxeSejourPlafondCentimes).toBeNull();
    expect(resultat.valeur?.fiscal?.mentionsLegales).toBeNull();
  });
});

describe("validation : zones et logements (FR-059)", () => {
  it("refuse un bloc zones ou logements qui n'est pas un tableau", () => {
    expect(validerConfiguration({ ...base, zones: {} }).erreurs.join(" ")).toMatch(
      /zones/,
    );
    expect(
      validerConfiguration({ ...base, logements: {} }).erreurs.join(" "),
    ).toMatch(/logements/);
  });

  it("refuse une zone sans nom et neutralise une couleur invalide", () => {
    const resultat = validerConfiguration({
      ...base,
      zones: [{ nom: "" }, { nom: "Nord", couleur: "bleu", description: "d" }],
    });
    expect(resultat.erreurs.join(" ")).toMatch(/zones\[0\]\.nom/);
    const bon = validerConfiguration({
      ...base,
      zones: [{ nom: "Nord", couleur: "bleu" }],
    });
    expect(bon.ok).toBe(true);
    expect(bon.valeur?.zones[0]).toEqual({
      nom: "Nord",
      couleur: null,
      description: null,
    });
  });

  it("refuse un logement sans nom, un buffer et un cutoff invalides", () => {
    const resultat = validerConfiguration({
      ...base,
      logements: [
        {
          code: "A",
          nom: "",
          bufferJours: 0,
          cutoffJours: 0,
          strategiePrix: "equilibre",
          guideLangueDefaut: "fr",
          zone: null,
        },
        {
          code: "B",
          nom: "B",
          bufferJours: 8,
          cutoffJours: 400,
          strategiePrix: "equilibre",
          guideLangueDefaut: "fr",
          zone: null,
        },
      ],
    });
    expect(resultat.erreurs.join(" ")).toMatch(/logements\[0\]\.nom/);
    expect(resultat.erreurs.join(" ")).toMatch(/logements\[1\]\.bufferJours/);
    expect(resultat.erreurs.join(" ")).toMatch(/logements\[1\]\.cutoffJours/);
  });

  it("refuse une langue absente et ramène une langue inconnue à « fr »", () => {
    const absente = validerConfiguration({
      ...base,
      logements: [
        {
          code: "A",
          nom: "A",
          bufferJours: 0,
          cutoffJours: 0,
          strategiePrix: "equilibre",
          zone: null,
        },
      ],
    });
    expect(absente.erreurs.join(" ")).toMatch(/guideLangueDefaut/);

    const inconnue = validerConfiguration({
      ...base,
      logements: [
        {
          code: "A",
          nom: "A",
          bufferJours: 0,
          cutoffJours: 0,
          strategiePrix: "equilibre",
          guideLangueDefaut: "xx",
          zone: null,
        },
      ],
    });
    expect(inconnue.ok).toBe(true);
    expect(inconnue.valeur?.logements[0]?.guideLangueDefaut).toBe("fr");
    expect(inconnue.avertissements.join(" ")).toMatch(/xx/);
  });

  it("accepte les nouvelles langues du registre, zh-CN comprise", () => {
    const resultat = validerConfiguration({
      ...base,
      logements: [
        {
          code: "A",
          nom: "A",
          bufferJours: 0,
          cutoffJours: 0,
          strategiePrix: "equilibre",
          guideLangueDefaut: "zh-CN",
          zone: null,
        },
      ],
    });
    expect(resultat.ok).toBe(true);
    expect(resultat.valeur?.logements[0]?.guideLangueDefaut).toBe("zh-CN");
    expect(resultat.avertissements).toEqual([]);
  });

  it("ignore une entrée de logement qui n'est pas un objet", () => {
    const resultat = validerConfiguration({ ...base, logements: [null] });
    expect(resultat.erreurs.join(" ")).toMatch(/logements\[0\]\.code/);
  });
});

describe("validation : réglages de plateforme (FR-059)", () => {
  it("accepte des seuils, cadences et règles d'escalade valides", () => {
    const resultat = validerConfiguration({
      ...base,
      reglages: {
        seuilsAlerte: {
          disqueGo: 5,
          tlsJours: 30,
          heartbeatBoxMinutes: 60,
          notificationDelaiMinutes: 15,
        },
        cadencesTaches: { "sync-ota": 15 },
        reglesEscalade: {
          delaiPremiereReponseMinutes: 0,
          motsClesUrgence: ["urgent", ""],
        },
      },
    });
    expect(resultat.ok).toBe(true);
    expect(resultat.valeur?.reglages).toEqual({
      seuilsAlerte: {
        disqueGo: 5,
        tlsJours: 30,
        heartbeatBoxMinutes: 60,
        notificationDelaiMinutes: 15,
      },
      cadencesTaches: { "sync-ota": 15 },
      reglesEscalade: {
        delaiPremiereReponseMinutes: 0,
        motsClesUrgence: ["urgent"],
      },
    });
  });

  it("refuse un seuil, une cadence ou un délai hors bornes", () => {
    const resultat = validerConfiguration({
      ...base,
      reglages: {
        seuilsAlerte: {
          disqueGo: -1,
          tlsJours: 0,
          heartbeatBoxMinutes: 20_000,
          notificationDelaiMinutes: 0,
        },
        cadencesTaches: { "sync-ota": 0 },
        reglesEscalade: {
          delaiPremiereReponseMinutes: 999_999,
          motsClesUrgence: "urgent",
        },
      },
    });
    const texte = resultat.erreurs.join(" ");
    expect(texte).toMatch(/seuilsAlerte\.disqueGo/);
    expect(texte).toMatch(/seuilsAlerte\.tlsJours/);
    expect(texte).toMatch(/seuilsAlerte\.heartbeatBoxMinutes/);
    expect(texte).toMatch(/seuilsAlerte\.notificationDelaiMinutes/);
    expect(texte).toMatch(/cadencesTaches\.sync-ota/);
    expect(texte).toMatch(/delaiPremiereReponseMinutes/);
    expect(texte).toMatch(/motsClesUrgence/);
  });

  it("ignore un module non booléen en avertissant", () => {
    const resultat = validerConfiguration({
      ...base,
      modules: { pricing: "oui", inbox: true },
    });
    expect(resultat.ok).toBe(true);
    expect(resultat.valeur?.modules).toEqual({ inbox: true });
    expect(resultat.avertissements.join(" ")).toMatch(/modules\.pricing/);
  });

  it("ignore un bloc réglages qui n'est pas un objet", () => {
    const resultat = validerConfiguration({ ...base, reglages: "oui" });
    expect(resultat.ok).toBe(true);
    expect(resultat.valeur?.reglages).toEqual({});
  });

  it("n'écrit que les seuils fournis et accepte une escalade vide", () => {
    const resultat = validerConfiguration({
      ...base,
      reglages: {
        seuilsAlerte: { tlsJours: 7 },
        cadencesTaches: {},
        reglesEscalade: {},
      },
    });
    expect(resultat.ok).toBe(true);
    expect(resultat.valeur?.reglages.seuilsAlerte).toEqual({ tlsJours: 7 });
    expect(resultat.valeur?.reglages.cadencesTaches).toEqual({});
    expect(resultat.valeur?.reglages.reglesEscalade).toEqual({});
  });
});

describe("validation : doublons et branches résiduelles (FR-059)", () => {
  it("garde la première zone d'un doublon et la signale", () => {
    const resultat = validerConfiguration({
      ...base,
      zones: [
        { nom: "Centre", couleur: "#000000" },
        { nom: "centre", couleur: "#ffffff" },
      ],
    });
    expect(resultat.ok).toBe(true);
    expect(resultat.valeur?.zones).toEqual([
      { nom: "Centre", couleur: "#000000", description: null },
    ]);
    expect(resultat.avertissements.join(" ")).toMatch(/Zone « centre » en double/);
  });

  it("refuse une fiscalité incomplète (champs absents)", () => {
    const resultat = validerConfiguration({
      ...base,
      fiscal: { prefixeFacture: "FAC" },
    });
    expect(resultat.ok).toBe(false);
    expect(resultat.erreurs.join(" ")).toMatch(/tauxTvaBp/);
    expect(resultat.erreurs.join(" ")).toMatch(/taxeSejourNuitPersonneCentimes/);
  });

  it("accepte une zone null et une zone avec description", () => {
    const resultat = validerConfiguration({
      ...base,
      zones: [null, { nom: "Sud", description: "littoral" }],
    });
    expect(resultat.ok).toBe(false);
    expect(resultat.erreurs.join(" ")).toMatch(/zones\[0\]\.nom/);
    expect(
      validerConfiguration({ ...base, zones: [{ nom: "Sud", description: "littoral" }] })
        .valeur?.zones[0],
    ).toEqual({ nom: "Sud", couleur: null, description: "littoral" });
  });

  it("accepte un bloc espaces complet, même avec une valeur vide", () => {
    const resultat = validerConfiguration({
      ...base,
      espaces: { nature: "", regime: "reel", tva: "oui" },
    });
    expect(resultat.valeur?.espaces).toEqual({
      nature: undefined,
      regime: "reel",
      tva: "oui",
    });
  });

  it("accepte un source sans nom lisible", () => {
    const resultat = validerConfiguration({ ...base, source: {} });
    expect(resultat.valeur?.source).toEqual({ slug: "", nom: "" });
  });
});

describe("diff avant import (FR-059)", () => {
  it("marque à créer un logement absent de la cible", () => {
    const diff = calculerDiff(fichierValide(), cibleVide());
    expect(diff.resume.crees).toBe(1);
    expect(diff.resume.modifies).toBe(0);
    expect(diff.zonesACreer).toEqual(["Centre"]);
    expect(diffSansEffet(diff)).toBe(false);
  });

  it("marque à modifier un logement dont un champ change", () => {
    const fichier = fichierValide();
    const cible: EtatCible = {
      logements: {
        "LOG-001": { ...fichier.logements[0]!, bufferJours: 3 },
      },
      zones: ["Centre"],
      fiscal: fichier.fiscal,
      modules: {},
    };
    const diff = calculerDiff(fichier, cible);
    expect(diff.resume.modifies).toBe(1);
    expect(diff.logements[0]?.champs).toEqual([
      { champ: "bufferJours", avant: 3, apres: 1 },
    ]);
    expect(diff.zonesACreer).toEqual([]);
    expect(diff.fiscalChange).toBe(false);
  });

  it("ne change rien quand le fichier décrit déjà l'état cible", () => {
    const fichier = fichierValide();
    const cible: EtatCible = {
      logements: { "LOG-001": fichier.logements[0]! },
      zones: ["Centre"],
      fiscal: fichier.fiscal,
      modules: {},
    };
    const diff = calculerDiff(fichier, cible);
    expect(diff.resume).toMatchObject({
      crees: 0,
      modifies: 0,
      inchanges: 1,
      zonesACreer: 0,
      fiscal: false,
      modules: 0,
    });
    expect(diffSansEffet(diff)).toBe(true);
  });

  it("signale les changements de fiscalité et de modules", () => {
    const fichier = fichierValide({ modules: { pricing: true } });
    const cible: EtatCible = {
      logements: {},
      zones: ["Centre"],
      fiscal: { ...fichier.fiscal!, tauxTvaBp: 2_000 },
      modules: { pricing: false },
    };
    const diff = calculerDiff(fichier, cible);
    expect(diff.fiscalChange).toBe(true);
    expect(diff.modulesChanges).toEqual([
      { module: "pricing", avant: false, apres: true },
    ]);
  });

  it("compare deux fiscalités, absente d'un côté ou de l'autre", () => {
    const fichier = fichierValide();
    expect(
      calculerDiff(fichier, {
        logements: {},
        zones: ["Centre"],
        fiscal: null,
        modules: {},
      }).fiscalChange,
    ).toBe(true);
    expect(
      calculerDiff(
        { ...fichier, fiscal: null },
        { logements: {}, zones: [], fiscal: fichier.fiscal, modules: {} },
      ).fiscalChange,
    ).toBe(true);
  });

  it("détecte un écart sur les mentions légales", () => {
    const fichier = fichierValide();
    const diff = calculerDiff(fichier, {
      logements: {},
      zones: ["Centre"],
      fiscal: { ...fichier.fiscal!, mentionsLegales: "mentions" },
      modules: {},
    });
    expect(diff.fiscalChange).toBe(true);
  });

  it("détecte un écart sur chacune des autres valeurs fiscales", () => {
    const fichier = fichierValide();
    const cible: EtatCible = {
      logements: {},
      zones: [],
      fiscal: fichier.fiscal,
      modules: {},
    };
    const variantes = [
      { tauxTvaBp: 2_000 },
      { taxeSejourNuitPersonneCentimes: 999 },
      { taxeSejourPlafondCentimes: null },
      { prefixeFacture: "XYZ" },
    ];
    for (const variante of variantes) {
      const diff = calculerDiff(fichier, {
        ...cible,
        fiscal: { ...fichier.fiscal!, ...variante },
      });
      expect(diff.fiscalChange, JSON.stringify(variante)).toBe(true);
    }
  });

  it("marque inchangé un logement sans zone des deux côtés", () => {
    const fichier = fichierValide({
      logements: [
        {
          code: "LOG-002",
          nom: "Sans zone",
          bufferJours: 0,
          cutoffJours: 0,
          strategiePrix: "remplissage",
          guideLangueDefaut: "en",
          zone: null,
        },
      ],
      zones: [],
    });
    const diff = calculerDiff(fichier, {
      logements: { "LOG-002": fichier.logements[0]! },
      zones: [],
      fiscal: fichier.fiscal,
      modules: {},
    });
    expect(diff.resume.inchanges).toBe(1);
    expect(diff.zonesExistantes).toEqual([]);
  });

  it("liste une zone existante sans la recréer (casse ignorée)", () => {
    const fichier = fichierValide();
    const diff = calculerDiff(fichier, {
      logements: {},
      zones: ["CENTRE"],
      fiscal: fichier.fiscal,
      modules: {},
    });
    expect(diff.zonesACreer).toEqual([]);
    expect(diff.zonesExistantes).toEqual(["Centre"]);
  });

  it("un module absent de la cible compte comme fermé", () => {
    const fichier = fichierValide({ modules: { inbox: true } });
    const diff = calculerDiff(fichier, {
      logements: {},
      zones: [],
      fiscal: fichier.fiscal,
      modules: {},
    });
    expect(diff.modulesChanges).toEqual([
      { module: "inbox", avant: false, apres: true },
    ]);
  });

  it("signale aussi un module à fermer et un champ remis à null", () => {
    const fichier = fichierValide({
      modules: { pricing: false },
      logements: [
        {
          code: "LOG-001",
          nom: "Studio Bastille",
          bufferJours: 1,
          cutoffJours: 2,
          strategiePrix: "equilibre",
          guideLangueDefaut: "fr",
          zone: null,
        },
      ],
      zones: [],
    });
    const diff = calculerDiff(fichier, {
      logements: {
        "LOG-001": {
          code: "LOG-001",
          nom: "Studio Bastille",
          bufferJours: 1,
          cutoffJours: 2,
          strategiePrix: "equilibre",
          guideLangueDefaut: "fr",
          zone: "Centre",
        },
      },
      zones: ["Centre"],
      fiscal: fichier.fiscal,
      modules: { pricing: true },
    });
    expect(diff.modulesChanges).toEqual([
      { module: "pricing", avant: true, apres: false },
    ]);
    expect(diff.logements[0]?.champs).toEqual([
      { champ: "zone", avant: "Centre", apres: null },
    ]);
  });
});

describe("nom de fichier exporté (FR-059)", () => {
  it("porte le slug de l'espace et la date, sans caractère de chemin", () => {
    const nom = nomFichierConfiguration("lcd", new Date("2026-12-01T12:00:00Z"));
    expect(nom).toBe("lcd-configuration-lcd-2026-12-01.json");
    expect(nomFichierConfiguration("../etc", new Date("2026-12-01T12:00:00Z"))).toBe(
      "lcd-configuration----etc-2026-12-01.json",
    );
    expect(nomFichierConfiguration("", new Date("2026-12-01T12:00:00Z"))).toBe(
      "lcd-configuration-espace-2026-12-01.json",
    );
  });
});

describe("options d'import sûres par défaut (FR-059)", () => {
  it("n'applique pas les modules ni les réglages de plateforme par défaut", () => {
    expect(OPTIONS_IMPORT_DEFAUT.appliquerModules).toBe(false);
    expect(OPTIONS_IMPORT_DEFAUT.appliquerReglages).toBe(false);
    expect(OPTIONS_IMPORT_DEFAUT.creerLogementsInconnus).toBe(true);
  });
});
