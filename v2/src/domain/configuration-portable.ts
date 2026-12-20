/**
 * Configuration portable d'un espace (spec 006, FR-059).
 *
 * Exporter puis réimporter la **configuration** d'un espace — jamais ses
 * données. Ce fichier ne connaît ni base ni HTTP : il définit le format du
 * fichier, le valide et calcule ce que l'import changerait. C'est ce qui rend
 * l'export réimportable sur une autre installation (autre machine, autre
 * espace) alors que l'export complet du tenant (`/api/exports/tenant`) est un
 * dump de données avec des identifiants de base, donc non réimportable.
 *
 * Trois règles de sûreté, parce qu'un import ne doit jamais surprendre :
 *
 * 1. **Aucun identifiant de base dans le fichier.** Les logements sont
 *    désignés par leur `code` (unique par tenant en base), les zones par leur
 *    `nom` : deux installations différentes produisent le même fichier pour
 *    la même configuration.
 * 2. **Aucune donnée personnelle.** Pas d'utilisateur, pas de réservation,
 *    pas de message, pas de secret (mot de passe Wi-Fi, code d'accès). Seuls
 *    les réglages voyagent.
 * 3. **Un fichier se valide avant d'écrire.** Un format inconnu, une version
 *    plus récente ou une valeur hors bornes est refusé avec la liste des
 *    erreurs, jamais appliqué à moitié.
 */
import { LANGUES_PUBLIQUES } from "./page-publique";

/** Version du format de fichier, incrémentée à chaque changement de forme. */
export const FORMAT_CONFIGURATION = "lcd-configuration";
export const VERSION_CONFIGURATION = 1;

/** Nom du fichier produit par l'export. */
export function nomFichierConfiguration(
  slug: string,
  date = new Date(),
): string {
  const propre = (slug || "espace").replace(/[^a-z0-9-]/gi, "-").toLowerCase();
  const jour = date.toISOString().slice(0, 10);
  return `lcd-configuration-${propre}-${jour}.json`;
}

/** Réglages d'un logement, désigné par son `code` stable. */
export interface LogementConfiguration {
  code: string;
  nom: string;
  bufferJours: number;
  cutoffJours: number;
  strategiePrix: string;
  guideLangueDefaut: string;
  zone: string | null;
}

/** Paramètres fiscaux (montants en centimes, taux en points de base). */
export interface FiscalConfiguration {
  tauxTvaBp: number;
  taxeSejourNuitPersonneCentimes: number;
  taxeSejourPlafondCentimes: number | null;
  prefixeFacture: string;
  mentionsLegales: string | null;
}

/** Zone opérationnelle, désignée par son nom (unique par tenant en base). */
export interface ZoneConfiguration {
  nom: string;
  couleur: string | null;
  description: string | null;
}

/**
 * Réglages de plateforme (`parametres_site`) exportables. Liste fermée et
 * explicite : seules les clés ci-dessous voyagent, une clé inconnue en base
 * n'est jamais exportée (elle pourrait porter un état interne).
 */
export interface ReglagesPlateforme {
  seuilsAlerte?: {
    disqueGo?: number;
    tlsJours?: number;
    heartbeatBoxMinutes?: number;
    notificationDelaiMinutes?: number;
  };
  cadencesTaches?: Record<string, number>;
  reglesEscalade?: {
    delaiPremiereReponseMinutes?: number;
    motsClesUrgence?: readonly string[];
  };
}

/** Modules activés de l'espace (`tenants.flags`, un `true` = ouvert). */
export type ModulesConfiguration = Record<string, boolean>;

/** Contenu d'un fichier de configuration portable. */
export interface ConfigurationPortable {
  format: typeof FORMAT_CONFIGURATION;
  version: number;
  exporteLe: string;
  /** Slug de l'espace d'origine : informatif, jamais utilisé pour écrire. */
  source: { slug: string; nom: string } | null;
  espaces?: {
    nature?: string;
    regime?: string;
    tva?: string;
  };
  fiscal: FiscalConfiguration | null;
  zones: ZoneConfiguration[];
  logements: LogementConfiguration[];
  reglages: ReglagesPlateforme;
  modules: ModulesConfiguration;
}

export interface ResultatValidation {
  ok: boolean;
  erreurs: string[];
  /** Configuration normalisée, présente seulement si `ok`. */
  valeur: ConfigurationPortable | null;
  /** Avertissements non bloquants (champ ignoré, valeur par défaut). */
  avertissements: string[];
}

const STRATEGIES_PRIX = ["remplissage", "equilibre", "revenu"] as const;
/** Langues de guide acceptées à l'import : tout le registre public. */
const LANGUES = LANGUES_PUBLIQUES;
const LONGUEUR_CODE_LANGUE = Math.max(...LANGUES.map((langue) => langue.length));

function objet(valeur: unknown): Record<string, unknown> | null {
  return valeur && typeof valeur === "object" && !Array.isArray(valeur)
    ? (valeur as Record<string, unknown>)
    : null;
}

function entier(
  valeur: unknown,
  min: number,
  max: number,
): number | null {
  if (typeof valeur !== "number" || !Number.isFinite(valeur)) return null;
  if (!Number.isInteger(valeur)) return null;
  return valeur >= min && valeur <= max ? valeur : null;
}

function texte(valeur: unknown, max: number): string | null {
  if (typeof valeur !== "string") return null;
  const propre = valeur.trim();
  return propre && propre.length <= max ? propre : null;
}

function codeLogement(valeur: unknown): string | null {
  const brut = texte(valeur, 60);
  // Même forme que la contrainte de la base : pas d'espace, pas de caractère
  // de contrôle, casse conservée.
  return brut && /^[A-Za-z0-9._-]{1,60}$/.test(brut) ? brut : null;
}

/**
 * Valide un contenu (objet déjà parsé, ou JSON brut) et renvoie la
 * configuration normalisée. Ne lève jamais : toutes les erreurs sont
 * rassemblées pour être affichées d'un coup.
 */
export function validerConfiguration(brut: unknown): ResultatValidation {
  const erreurs: string[] = [];
  const avertissements: string[] = [];

  let contenu: unknown = brut;
  if (typeof brut === "string") {
    try {
      contenu = JSON.parse(brut);
    } catch {
      return {
        ok: false,
        erreurs: ["Le fichier n’est pas un JSON valide."],
        valeur: null,
        avertissements,
      };
    }
  }

  const racine = objet(contenu);
  if (!racine) {
    return {
      ok: false,
      erreurs: ["Le fichier doit contenir un objet JSON."],
      valeur: null,
      avertissements,
    };
  }

  if (racine.format !== FORMAT_CONFIGURATION) {
    erreurs.push(
      `Ce fichier n’est pas une configuration LCD (format « ${FORMAT_CONFIGURATION} » attendu).`,
    );
  }
  const version = entier(racine.version, 1, 10_000);
  if (version === null) {
    erreurs.push("Version de fichier absente ou invalide.");
  } else if (version > VERSION_CONFIGURATION) {
    erreurs.push(
      `Fichier produit par une version plus récente (${version}) : mettre à jour l’application avant d’importer.`,
    );
  }

  // --- Espace (informatif) --------------------------------------------------
  const sourceBrute = objet(racine.source);
  const source = sourceBrute
    ? {
        slug: texte(sourceBrute.slug, 80) ?? "",
        nom: texte(sourceBrute.nom, 120) ?? "",
      }
    : null;

  const espacesBrut = objet(racine.espaces);
  const espaces = espacesBrut
    ? {
        nature: texte(espacesBrut.nature, 40) || undefined,
        regime: texte(espacesBrut.regime, 60) || undefined,
        tva: texte(espacesBrut.tva, 20) || undefined,
      }
    : undefined;

  // --- Fiscal ---------------------------------------------------------------
  let fiscal: FiscalConfiguration | null = null;
  if (racine.fiscal !== undefined && racine.fiscal !== null) {
    const f = objet(racine.fiscal);
    if (!f) {
      erreurs.push("Bloc « fiscal » invalide.");
    } else {
      const taux = entier(f.tauxTvaBp, 0, 10_000);
      const taxe = entier(f.taxeSejourNuitPersonneCentimes, 0, 10_000_000);
      const plafond =
        f.taxeSejourPlafondCentimes === null ||
        f.taxeSejourPlafondCentimes === undefined
          ? null
          : entier(f.taxeSejourPlafondCentimes, 0, 10_000_000);
      const prefixe = texte(f.prefixeFacture, 8);
      if (taux === null) erreurs.push("fiscal.tauxTvaBp : entier de 0 à 10 000 attendu.");
      if (taxe === null)
        erreurs.push("fiscal.taxeSejourNuitPersonneCentimes : entier attendu.");
      if (plafond === null && f.taxeSejourPlafondCentimes != null)
        erreurs.push("fiscal.taxeSejourPlafondCentimes : entier ou null attendu.");
      if (prefixe === null || !/^[A-Z0-9]{2,8}$/.test(prefixe))
        erreurs.push("fiscal.prefixeFacture : 2 à 8 caractères A-Z ou 0-9 attendus.");
      if (
        taux !== null &&
        taxe !== null &&
        prefixe !== null &&
        /^[A-Z0-9]{2,8}$/.test(prefixe)
      ) {
        fiscal = {
          tauxTvaBp: taux,
          taxeSejourNuitPersonneCentimes: taxe,
          taxeSejourPlafondCentimes: plafond,
          prefixeFacture: prefixe,
          mentionsLegales: texte(f.mentionsLegales, 4_000),
        };
      }
    }
  }

  // --- Zones ----------------------------------------------------------------
  const zones: ZoneConfiguration[] = [];
  const nomsZones = new Set<string>();
  if (racine.zones !== undefined) {
    if (!Array.isArray(racine.zones)) {
      erreurs.push("Bloc « zones » : tableau attendu.");
    } else {
      racine.zones.forEach((entree, index) => {
        const z = objet(entree);
        const nom = z ? texte(z.nom, 80) : null;
        if (!nom) {
          erreurs.push(`zones[${index}].nom : texte de 1 à 80 caractères attendu.`);
          return;
        }
        if (nomsZones.has(nom.toLowerCase())) {
          avertissements.push(`Zone « ${nom} » en double : seule la première est gardée.`);
          return;
        }
        nomsZones.add(nom.toLowerCase());
        // `z` est non nul ici : un nom vide a déjà renvoyé plus haut.
        const couleur = texte(z!.couleur, 20);
        zones.push({
          nom,
          couleur: couleur && /^#[0-9a-fA-F]{3,8}$/.test(couleur) ? couleur : null,
          description: texte(z!.description, 500),
        });
      });
    }
  }

  // --- Logements ------------------------------------------------------------
  const logements: LogementConfiguration[] = [];
  const codes = new Set<string>();
  if (racine.logements !== undefined) {
    if (!Array.isArray(racine.logements)) {
      erreurs.push("Bloc « logements » : tableau attendu.");
    } else {
      racine.logements.forEach((entree, index) => {
        const l = objet(entree);
        const code = l ? codeLogement(l.code) : null;
        const nom = l ? texte(l.nom, 120) : null;
        if (!code) {
          erreurs.push(
            `logements[${index}].code : 1 à 60 caractères A-Z a-z 0-9 . _ - attendus.`,
          );
          return;
        }
        if (codes.has(code)) {
          avertissements.push(`Logement « ${code} » en double : seul le premier est gardé.`);
          return;
        }
        if (!nom) {
          erreurs.push(`logements[${index}].nom : texte de 1 à 120 caractères attendu.`);
          return;
        }
        codes.add(code);
        const buffer = entier(l!.bufferJours, 0, 7);
        const cutoff = entier(l!.cutoffJours, 0, 365);
        const strategie = texte(l!.strategiePrix, 20);
        const langue = texte(l!.guideLangueDefaut, LONGUEUR_CODE_LANGUE);
        if (buffer === null) {
          erreurs.push(`logements[${index}].bufferJours : entier de 0 à 7 attendu.`);
        }
        if (cutoff === null) {
          erreurs.push(`logements[${index}].cutoffJours : entier de 0 à 365 attendu.`);
        }
        if (!strategie || !(STRATEGIES_PRIX as readonly string[]).includes(strategie)) {
          erreurs.push(
            `logements[${index}].strategiePrix : remplissage, equilibre ou revenu attendu.`,
          );
        }
        if (langue === null) {
          erreurs.push(`logements[${index}].guideLangueDefaut : langue attendue.`);
        } else if (!(LANGUES as readonly string[]).includes(langue)) {
          avertissements.push(
            `logements[${index}].guideLangueDefaut « ${langue} » inconnue : « fr » appliqué.`,
          );
        }
        if (
          buffer !== null &&
          cutoff !== null &&
          strategie &&
          (STRATEGIES_PRIX as readonly string[]).includes(strategie) &&
          langue !== null
        ) {
          const zone = texte(l!.zone, 80);
          logements.push({
            code,
            nom,
            bufferJours: buffer,
            cutoffJours: cutoff,
            strategiePrix: strategie,
            guideLangueDefaut: (LANGUES as readonly string[]).includes(langue)
              ? langue
              : "fr",
            zone,
          });
        }
      });
    }
  }

  // Une zone citée par un logement doit exister dans le fichier, sinon le
  // rattachement serait perdu sans le dire.
  for (const logement of logements) {
    if (logement.zone && !nomsZones.has(logement.zone.toLowerCase())) {
      erreurs.push(
        `Logement « ${logement.code} » : zone « ${logement.zone} » absente du fichier.`,
      );
    }
  }

  // --- Réglages de plateforme ----------------------------------------------
  const reglages: ReglagesPlateforme = {};
  const reglagesBrut = objet(racine.reglages);
  if (reglagesBrut) {
    const seuils = objet(reglagesBrut.seuilsAlerte);
    if (seuils) {
      const valeurs: NonNullable<ReglagesPlateforme["seuilsAlerte"]> = {};
      const bornes: Record<string, [number, number]> = {
        disqueGo: [0, 10_000],
        tlsJours: [1, 365],
        heartbeatBoxMinutes: [1, 10_080],
        notificationDelaiMinutes: [1, 10_080],
      };
      for (const [cle, [min, max]] of Object.entries(bornes)) {
        if (seuils[cle] === undefined) continue;
        const n = entier(seuils[cle], min, max);
        if (n === null) {
          erreurs.push(`reglages.seuilsAlerte.${cle} : entier de ${min} à ${max} attendu.`);
        } else {
          (valeurs as Record<string, number>)[cle] = n;
        }
      }
      reglages.seuilsAlerte = valeurs;
    }
    const cadences = objet(reglagesBrut.cadencesTaches);
    if (cadences) {
      const valeurs: Record<string, number> = {};
      for (const [nom, valeur] of Object.entries(cadences)) {
        const n = entier(valeur, 1, 30 * 24 * 60);
        if (n === null) {
          erreurs.push(
            `reglages.cadencesTaches.${nom} : entier de 1 à 43 200 minutes attendu.`,
          );
        } else {
          valeurs[nom] = n;
        }
      }
      reglages.cadencesTaches = valeurs;
    }
    const escalade = objet(reglagesBrut.reglesEscalade);
    if (escalade) {
      const valeurs: NonNullable<ReglagesPlateforme["reglesEscalade"]> = {};
      if (escalade.delaiPremiereReponseMinutes !== undefined) {
        const n = entier(escalade.delaiPremiereReponseMinutes, 0, 525_600);
        if (n === null) {
          erreurs.push(
            "reglages.reglesEscalade.delaiPremiereReponseMinutes : entier attendu.",
          );
        } else {
          valeurs.delaiPremiereReponseMinutes = n;
        }
      }
      if (escalade.motsClesUrgence !== undefined) {
        if (!Array.isArray(escalade.motsClesUrgence)) {
          erreurs.push("reglages.reglesEscalade.motsClesUrgence : tableau attendu.");
        } else {
          valeurs.motsClesUrgence = escalade.motsClesUrgence
            .map((mot) => texte(mot, 40))
            .filter((mot): mot is string => mot !== null);
        }
      }
      reglages.reglesEscalade = valeurs;
    }
  }

  // --- Modules --------------------------------------------------------------
  const modules: ModulesConfiguration = {};
  const modulesBrut = objet(racine.modules);
  if (modulesBrut) {
    for (const [cle, valeur] of Object.entries(modulesBrut)) {
      if (typeof valeur !== "boolean") {
        avertissements.push(`modules.${cle} ignoré : booléen attendu.`);
        continue;
      }
      modules[cle] = valeur;
    }
  }

  if (erreurs.length > 0) {
    return { ok: false, erreurs, valeur: null, avertissements };
  }

  return {
    ok: true,
    erreurs,
    avertissements,
    valeur: {
      format: FORMAT_CONFIGURATION,
      version: VERSION_CONFIGURATION,
      exporteLe: texte(racine.exporteLe, 40) ?? new Date().toISOString(),
      source,
      espaces,
      fiscal,
      zones,
      logements,
      reglages,
      modules,
    },
  };
}

/** Ce qu'un import changerait sur un logement existant. */
export interface DiffLogement {
  code: string;
  nom: string;
  action: "creer" | "modifier" | "inchange";
  champs: { champ: string; avant: unknown; apres: unknown }[];
}

export interface DiffConfiguration {
  logements: DiffLogement[];
  zonesACreer: string[];
  zonesExistantes: string[];
  fiscalChange: boolean;
  modulesChanges: { module: string; avant: boolean; apres: boolean }[];
  /** Comptes pour l'écran et l'audit. */
  resume: {
    crees: number;
    modifies: number;
    inchanges: number;
    zonesACreer: number;
    fiscal: boolean;
    modules: number;
  };
}

export interface EtatCible {
  /** Logements existants, par `code`. */
  logements: Record<string, LogementConfiguration>;
  /** Noms de zones existantes (casse conservée). */
  zones: string[];
  fiscal: FiscalConfiguration | null;
  modules: ModulesConfiguration;
}

const CHAMPS_COMPARES = [
  "nom",
  "bufferJours",
  "cutoffJours",
  "strategiePrix",
  "guideLangueDefaut",
  "zone",
] as const;

function memeValeur(a: unknown, b: unknown): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

function memeFiscal(
  a: FiscalConfiguration | null,
  b: FiscalConfiguration | null,
): boolean {
  if (a === null) return b === null;
  if (b === null) return false;
  return (
    a.tauxTvaBp === b.tauxTvaBp &&
    a.taxeSejourNuitPersonneCentimes === b.taxeSejourNuitPersonneCentimes &&
    a.taxeSejourPlafondCentimes === b.taxeSejourPlafondCentimes &&
    a.prefixeFacture === b.prefixeFacture &&
    (a.mentionsLegales ?? null) === (b.mentionsLegales ?? null)
  );
}

/**
 * Calcule ce que l'import appliquerait, sans rien écrire. L'écran affiche ce
 * diff avant confirmation ; l'import refuse d'écrire si `crees + modifies` est
 * nul (rien à faire) ou si le fichier est invalide (fait en amont).
 */
export function calculerDiff(
  fichier: ConfigurationPortable,
  cible: EtatCible,
): DiffConfiguration {
  const existantes = new Set(cible.zones.map((nom) => nom.toLowerCase()));
  const zonesACreer: string[] = [];
  for (const zone of fichier.zones) {
    if (!existantes.has(zone.nom.toLowerCase())) zonesACreer.push(zone.nom);
  }

  const logements: DiffLogement[] = fichier.logements.map((entrant) => {
    const actuel = cible.logements[entrant.code];
    if (!actuel) {
      return { code: entrant.code, nom: entrant.nom, action: "creer", champs: [] };
    }
    const champs = CHAMPS_COMPARES.filter(
      (champ) => !memeValeur(actuel[champ], entrant[champ]),
    ).map((champ) => ({
      champ,
      avant: actuel[champ],
      apres: entrant[champ],
    }));
    return {
      code: entrant.code,
      nom: entrant.nom,
      action: champs.length > 0 ? "modifier" : "inchange",
      champs,
    };
  });

  const modulesChanges = Object.entries(fichier.modules)
    .filter(([module, apres]) => (cible.modules[module] ?? false) !== apres)
    .map(([module, apres]) => ({
      module,
      avant: cible.modules[module] ?? false,
      apres,
    }));

  const fiscalChange = !memeFiscal(fichier.fiscal, cible.fiscal);

  return {
    logements,
    zonesACreer,
    zonesExistantes: fichier.zones
      .map((zone) => zone.nom)
      .filter((nom) => existantes.has(nom.toLowerCase())),
    fiscalChange,
    modulesChanges,
    resume: {
      crees: logements.filter((l) => l.action === "creer").length,
      modifies: logements.filter((l) => l.action === "modifier").length,
      inchanges: logements.filter((l) => l.action === "inchange").length,
      zonesACreer: zonesACreer.length,
      fiscal: fiscalChange,
      modules: modulesChanges.length,
    },
  };
}

/** Vrai si l'import n'écrirait rien du tout. */
export function diffSansEffet(diff: DiffConfiguration): boolean {
  return (
    diff.resume.crees === 0 &&
    diff.resume.modifies === 0 &&
    diff.resume.zonesACreer === 0 &&
    !diff.resume.fiscal &&
    diff.resume.modules === 0
  );
}

/**
 * Options d'import. `creerLogementsInconnus` à `false` = import strict : un
 * code absent de la cible est signalé, jamais créé (utile pour vérifier que
 * deux installations portent le même parc avant de synchroniser).
 */
export interface OptionsImport {
  creerLogementsInconnus?: boolean;
  appliquerFiscal?: boolean;
  appliquerModules?: boolean;
  appliquerReglages?: boolean;
}

export const OPTIONS_IMPORT_DEFAUT: Required<OptionsImport> = {
  creerLogementsInconnus: true,
  appliquerFiscal: true,
  appliquerModules: false,
  appliquerReglages: false,
};
