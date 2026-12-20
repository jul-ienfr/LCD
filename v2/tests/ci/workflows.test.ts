/**
 * Garde-fous de la chaîne d'intégration (FR-030 et FR-011, spec 006).
 *
 * Ces tests lisent les workflows GitHub Actions et la configuration de
 * couverture : ils empêchent la régression silencieuse qui a laissé la CI
 * rouge pendant des semaines (tests lancés avant le build, seuil de
 * couverture non appliqué, recette e2e non planifiée, workflows planifiés
 * morts parce qu'ils ne vivent que sur une branche non principale, audits
 * d'ergonomie qui écrivent dans leur relevé de référence, mises à jour de
 * dépendances qui ne seraient pas prouvées par la CI).
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";

const dossierWorkflows = new URL("../../../.github/workflows/", import.meta.url);
const racineV2 = new URL("../../", import.meta.url);

interface Etape {
  name?: string;
  run?: string;
  uses?: string;
  if?: string;
  env?: Record<string, string>;
}

interface Job {
  if?: string;
  steps?: Etape[];
  env?: Record<string, string>;
}

interface Workflow {
  on?: Record<string, unknown>;
  jobs?: Record<string, Job>;
}

function lireWorkflow(nom: string): Workflow {
  return parse(
    readFileSync(new URL(nom, dossierWorkflows), "utf8"),
  ) as Workflow;
}

function job(workflow: Workflow, nom: string): Job {
  const trouve = workflow.jobs?.[nom];
  if (!trouve) throw new Error(`Job "${nom}" introuvable.`);
  return trouve;
}

function indexEtape(steps: Etape[], motif: RegExp): number {
  return steps.findIndex((etape) => motif.test(etape.run ?? ""));
}

/**
 * Position d'une commande dans le script concaténé de toutes les étapes :
 * deux commandes d'une même étape multi-lignes gardent un ordre mesurable.
 */
function positionCommande(steps: Etape[], motif: RegExp): number {
  let position = 0;
  for (const etape of steps) {
    const script = etape.run ?? "";
    const trouve = script.search(motif);
    if (trouve >= 0) return position + trouve;
    position += script.length + 1;
  }
  return -1;
}

describe("v2-ci : build avant tests et couverture mesurée", () => {
  const workflow = lireWorkflow("v2-ci.yml");
  const web = job(workflow, "web");

  it("le build précède les tests (garde de budget JS, constitution III)", () => {
    const steps = web.steps ?? [];
    const iBuild = indexEtape(steps, /npm run build/);
    const iTests = indexEtape(steps, /npm run test:coverage/);
    expect(iBuild).toBeGreaterThanOrEqual(0);
    expect(iTests).toBeGreaterThanOrEqual(0);
    expect(iBuild).toBeLessThan(iTests);
  });

  it("migre la base avant les tests d'intégration (sinon portes-repository échoue)", () => {
    // `db:test-migrations` ne migre qu'une base jetable puis la supprime :
    // sans `db:migrate` sur la base du service, les tests qui parlent à
    // PostgreSQL échouent sur un schéma absent (relation "tenants").
    const steps = web.steps ?? [];
    const iMigrate = indexEtape(steps, /npm run db:migrate/);
    const iTests = indexEtape(steps, /npm run test:coverage/);
    expect(iMigrate).toBeGreaterThanOrEqual(0);
    expect(iTests).toBeGreaterThanOrEqual(0);
    expect(iMigrate).toBeLessThan(iTests);
  });

  it("la suite e2e n'essaie pas d'envoyer un vrai e-mail (aucun SMTP en CI)", () => {
    // Sans cet interrupteur, `EMAIL_ENABLED` vaut `true` par défaut et les
    // parcours « envoyer un message / une facture » échouent sur
    // `ECONNREFUSED 127.0.0.1:1025`. La suite e2e vit dans le job `release`.
    expect(job(workflow, "release").env?.EMAIL_ENABLED).toBe("false");
  });

  it("la couverture est mesurée avec un seuil de 100 % (SC-013)", () => {
    const config = readFileSync(new URL("vitest.config.mts", racineV2), "utf8");
    expect(config).toContain("thresholds");
    expect(config).toMatch(/lines:\s*100/);
    expect(config).toMatch(/functions:\s*100/);
    expect(config).toMatch(/statements:\s*100/);
    expect(config).toMatch(/branches:\s*100/);
    expect(config).toContain("src/domain");
    expect(config).toContain("src/application");
  });

  it("la CI bloque sur les contrôles i18n (spec 010, FR-016)", () => {
    const scripts = (web.steps ?? [])
      .map((etape) => etape.run ?? "")
      .join("\n");
    for (const script of ["i18n:parite", "i18n:etat", "i18n:emails", "i18n:placeholders"]) {
      expect(scripts).toContain(`npm run ${script}`);
    }
    // La parité passe avant le build : une clé manquante échoue tôt.
    const iParite = indexEtape(web.steps ?? [], /npm run i18n:parite/);
    const iBuild = indexEtape(web.steps ?? [], /npm run build/);
    expect(iParite).toBeGreaterThanOrEqual(0);
    expect(iParite).toBeLessThan(iBuild);
  });

  it("le job release rejoue les tests après le build", () => {
    const release = job(workflow, "release");
    const steps = release.steps ?? [];
    const iBuild = indexEtape(steps, /npm run build/);
    const iTests = indexEtape(steps, /npm run test:coverage/);
    expect(iBuild).toBeGreaterThanOrEqual(0);
    expect(iTests).toBeGreaterThanOrEqual(0);
    expect(iBuild).toBeLessThan(iTests);
  });
});

describe("recette e2e quotidienne (FR-030)", () => {
  const workflow = lireWorkflow("v2-recette-quotidienne.yml");
  const steps = job(workflow, "recette").steps ?? [];

  it("est planifiée au moins une fois par jour", () => {
    const schedule = workflow.on?.schedule as { cron?: string }[] | undefined;
    const crons = (schedule ?? []).map((entree) => entree.cron ?? "");
    expect(crons.length).toBeGreaterThan(0);
    for (const cron of crons) {
      const champs = cron.trim().split(/\s+/);
      expect(champs).toHaveLength(5);
      const [minute, heure, jourMois, mois, jourSemaine] = champs;
      // Tous les jours : les champs de date restent ouverts.
      expect(jourMois).toBe("*");
      expect(mois).toBe("*");
      expect(jourSemaine).toBe("*");
      // Une exécution quotidienne : heure et minute fixes, jamais étoilées.
      expect(heure).toMatch(/^\d+$/);
      expect(minute).toMatch(/^\d+$/);
    }
  });

  it("rejoue la suite e2e contre le build de production", () => {
    const iBuild = indexEtape(steps, /npm run build/);
    const iE2e = indexEtape(steps, /npm run test:e2e/);
    expect(iBuild).toBeGreaterThanOrEqual(0);
    expect(iE2e).toBeGreaterThanOrEqual(0);
    expect(iBuild).toBeLessThan(iE2e);
  });

  it("prépare un environnement complet (migrations, rôles, seeds)", () => {
    for (const commande of [
      "npm run db:migrate",
      "npm run db:seed",
      "npm run db:role-app",
    ]) {
      expect(steps.some((etape) => (etape.run ?? "").includes(commande))).toBe(
        true,
      );
    }
  });

  it("reste déclenchable manuellement", () => {
    expect(workflow.on).toHaveProperty("workflow_dispatch");
  });
});

describe("workflows planifiés : garde-fous", () => {
  const planifies = [
    "v2-backup.yml",
    "v2-relances.yml",
    "v2-sync-ota.yml",
    "v2-webhooks.yml",
    "v2-recette-quotidienne.yml",
  ];

  it.each(planifies)("%s garde ses déclencheurs", (nom) => {
    const workflow = lireWorkflow(nom);
    expect(workflow.on).toHaveProperty("schedule");
    expect(workflow.on).toHaveProperty("workflow_dispatch");
  });

  // Avant go-live, aucune application n'est déployée : ces jobs doivent être
  // ignorés proprement (garde `vars.LCD_APP_URL`) au lieu d'échouer en boucle.
  it.each([
    "v2-backup.yml",
    "v2-relances.yml",
    "v2-sync-ota.yml",
    "v2-webhooks.yml",
  ])("%s ne s'exécute qu'une fois l'application déployée", (nom) => {
    const jobs = Object.values(lireWorkflow(nom).jobs ?? {});
    expect(jobs.length).toBeGreaterThan(0);
    for (const entree of jobs) {
      expect(entree.if ?? "").toContain("vars.LCD_APP_URL");
    }
  });
});

describe("npm ci prépare les types (alias @/ pour tsx)", () => {
  // `tsx` résout l'alias `@/…` via `node_modules/$app/tsconfig.json`, un
  // placeholder que seul `svelte-kit sync` crée. Sans le script `prepare`,
  // un `db:seed` lancé avant tout `typecheck` échoue en CI
  // (`Cannot find package '@/lib'`) alors qu'il passe en local.
  it("le script prepare lance svelte-kit sync", () => {
    const pkg = JSON.parse(
      readFileSync(new URL("package.json", racineV2), "utf8"),
    ) as { scripts?: Record<string, string> };
    expect(pkg.scripts?.prepare ?? "").toContain("svelte-kit sync");
  });
});

describe("serveurs de prévisualisation : port explicite", () => {
  // adapter-node écoute sur PORT (3000 par défaut) : un workflow qui attend
  // BASE_URL (4173) sans exporter PORT voit le serveur démarrer ailleurs et
  // la sonde échoue en boucle.
  it.each(["qualite-ergonomie.yml", "v2-recette-quotidienne.yml"])(
    "%s aligne PORT sur l'URL attendue",
    (nom) => {
      const workflow = lireWorkflow(nom) as Workflow & {
        env?: Record<string, string>;
      };
      const portAttendu = (workflow.env?.BASE_URL ?? "http://127.0.0.1:4173")
        .split(":")
        .pop();
      const porteur = Object.values(workflow.jobs ?? {}).find((entree) =>
        (entree.steps ?? []).some((etape) =>
          /node build/.test(etape.run ?? ""),
        ),
      ) as (Job & { env?: Record<string, string> }) | undefined;
      if (!porteur) return;
      const etape = (porteur.steps ?? []).find((s) =>
        /node build/.test(s.run ?? ""),
      ) as (Etape & { env?: Record<string, string> }) | undefined;
      const port =
        etape?.env?.PORT ?? porteur.env?.PORT ?? workflow.env?.PORT ?? "3000";
      expect(port).toBe(portAttendu);
    },
  );
});

describe("audits ergonomie en CI : sortie en `apres-*`, jamais `baseline-*`", () => {
  // Les relevés de référence sont versionnés : en CI, lancer un script
  // d'audit avec sa sortie par défaut (`baseline-axe.json`,
  // `baseline-320.json`) heurte le garde-fou R-10 (refus d'écraser un relevé
  // de référence, code de sortie 2) — c'est ce qui faisait échouer
  // `qualite-ergonomie` à sa première étape d'audit. Chaque étape doit donc
  // nommer une sortie `apres-*`, ou un mode qui n'écrit aucun relevé.
  const workflow = lireWorkflow("qualite-ergonomie.yml") as Workflow & {
    env?: Record<string, string>;
  };
  const jobs = Object.values(workflow.jobs ?? {});
  const etapes = jobs.flatMap((entree) => entree.steps ?? []);

  function valeurEnv(cle: string): string | undefined {
    for (const entree of jobs) {
      const dansJob = entree.env?.[cle];
      if (dansJob) return dansJob;
      for (const etape of entree.steps ?? []) {
        const dansEtape = etape.env?.[cle];
        if (dansEtape) return dansEtape;
      }
    }
    return workflow.env?.[cle];
  }

  it("l'audit axe nomme sa sortie en `apres-*`", () => {
    const porteurs = etapes.filter((etape) =>
      /scripts\/audit-a11y\.mjs/.test(etape.run ?? ""),
    );
    expect(porteurs.length).toBeGreaterThan(0);
    for (const etape of porteurs) {
      const commande = etape.run ?? "";
      // `--verifier`, `--public` et `--staff` écrivent `apres-axe*.json`.
      const modeSur = /--verifier|--public|--staff/.test(commande);
      const sortie = etape.env?.AUDIT_OUT_NAME ?? valeurEnv("AUDIT_OUT_NAME");
      expect(modeSur || Boolean(sortie)).toBe(true);
      if (sortie) expect(sortie).not.toMatch(/baseline/i);
    }
  });

  it("l'audit 320 px nomme sa sortie en `apres-*`", () => {
    const porteurs = etapes.filter((etape) =>
      /scripts\/audit-ergonomie\.mjs/.test(etape.run ?? ""),
    );
    expect(porteurs.length).toBeGreaterThan(0);
    for (const etape of porteurs) {
      const commande = etape.run ?? "";
      // `--ecrire`, `--verifier` et `--sans-audit` n'écrivent aucun relevé ;
      // `--staff` et `--public` écrivent `apres-320-*.json`.
      const sansReleve = /--ecrire|--verifier|--sans-audit/.test(commande);
      const modePerimetre = /--staff|--public/.test(commande);
      const sortie = etape.env?.AUDIT_FICHIER ?? valeurEnv("AUDIT_FICHIER");
      expect(sansReleve || modePerimetre || Boolean(sortie)).toBe(true);
      if (sortie) expect(sortie).not.toMatch(/baseline/i);
    }
  });
});

describe("build en CI : DATABASE_URL toujours fournie", () => {
  // `vite build` force NODE_ENV=production et le build refuse de s'exécuter
  // sans DATABASE_URL : tout workflow qui construit la v2 doit la fournir.
  const workflowsAvecBuild = [
    "v2-ci.yml",
    "v2-recette-quotidienne.yml",
    "qualite-ergonomie.yml",
  ];

  it.each(workflowsAvecBuild)("%s fournit DATABASE_URL au build", (nom) => {
    const workflow = lireWorkflow(nom) as Workflow & {
      env?: Record<string, string>;
    };
    const jobs = Object.values(workflow.jobs ?? {});
    const construit = jobs.some((entree) =>
      (entree.steps ?? []).some((etape) => /npm run build/.test(etape.run ?? "")),
    );
    expect(construit).toBe(true);
    // DATABASE_URL doit être définie au niveau du workflow ou du job porteur.
    const porteur = jobs.find((entree) =>
      (entree.steps ?? []).some((etape) => /npm run build/.test(etape.run ?? "")),
    ) as (Job & { env?: Record<string, string> }) | undefined;
    const envJob = porteur?.env ?? {};
    const envWorkflow = workflow.env ?? {};
    expect(envJob.DATABASE_URL ?? envWorkflow.DATABASE_URL).toBeTruthy();
  });
});

describe("migrations sur base neuve : le rôle applicatif existe d'abord", () => {
  // Deux migrations accordent des droits à `lcd_app` sans garde `IF EXISTS`
  // (0062, 0103) : sur une base neuve, `db:migrate` échoue si le rôle n'a pas
  // été créé avant. Tout job qui migre une base vierge doit créer le rôle
  // d'abord.
  const workflowsAvecMigrations = [
    "v2-ci.yml",
    "v2-recette-quotidienne.yml",
    "qualite-ergonomie.yml",
  ];

  it("les migrations non gardées sont bien celles connues", () => {
    const nonGardees: string[] = [];
    for (const nom of [
      "0062_lyrical_pride.sql",
      "0103_domaine_public.sql",
    ]) {
      const sql = readFileSync(
        new URL(`drizzle/${nom}`, racineV2),
        "utf8",
      );
      if (!/IF EXISTS \(SELECT 1 FROM pg_roles/.test(sql)) nonGardees.push(nom);
    }
    expect(nonGardees).toEqual([
      "0062_lyrical_pride.sql",
      "0103_domaine_public.sql",
    ]);
  });

  it.each(workflowsAvecMigrations)(
    "%s crée le rôle avant de migrer",
    (nom) => {
      const workflow = lireWorkflow(nom);
      const porteur = Object.values(workflow.jobs ?? {}).find((entree) =>
        (entree.steps ?? []).some((etape) =>
          /npm run db:migrate/.test(etape.run ?? ""),
        ),
      ) as Job | undefined;
      expect(porteur).toBeTruthy();
      const steps = porteur?.steps ?? [];
      const iRole = positionCommande(steps, /npm run db:role-app/);
      const iMigrate = positionCommande(steps, /npm run db:migrate/);
      expect(iRole).toBeGreaterThanOrEqual(0);
      expect(iMigrate).toBeGreaterThanOrEqual(0);
      expect(iRole).toBeLessThan(iMigrate);
    },
  );
});

describe("mises à jour de dépendances proposées automatiquement (FR-011)", () => {
  // FR-011 / SC-014 : une mise à jour de dépendance passe du bot à
  // l'application sans veille manuelle. La proposition est automatique
  // (Dependabot, `.github/dependabot.yml`) ; la preuve est la CI de la v2,
  // qui tourne sur chaque proposition parce qu'elle vit dans `v2/` et
  // `.github/workflows/`.
  const config = parse(
    readFileSync(new URL("../dependabot.yml", dossierWorkflows), "utf8"),
  ) as {
    version?: number;
    updates?: {
      "package-ecosystem"?: string;
      directory?: string;
      "target-branch"?: string;
      schedule?: { interval?: string };
      "open-pull-requests-limit"?: number;
    }[];
  };

  it("couvre les dépendances npm de la v2, sur la branche de la CI", () => {
    expect(config.version).toBe(2);
    const npm = (config.updates ?? []).find(
      (entree) => entree["package-ecosystem"] === "npm",
    );
    expect(npm).toBeTruthy();
    expect(npm?.directory).toBe("/v2");
    expect(npm?.["target-branch"]).toBe("v2");
  });

  it("propose au moins chaque semaine, sans inonder la revue", () => {
    expect((config.updates ?? []).length).toBeGreaterThan(0);
    for (const entree of config.updates ?? []) {
      expect(entree.schedule?.interval).toBe("weekly");
      expect(entree["open-pull-requests-limit"] ?? 0).toBeGreaterThan(0);
    }
  });

  it("suit aussi les actions GitHub des workflows", () => {
    const actions = (config.updates ?? []).find(
      (entree) => entree["package-ecosystem"] === "github-actions",
    );
    expect(actions).toBeTruthy();
    expect(actions?.directory).toBe("/");
  });

  it("chaque proposition est prouvée par v2-ci (chemins et branches)", () => {
    const workflow = lireWorkflow("v2-ci.yml");
    const push = workflow.on?.push as
      | { branches?: string[]; paths?: string[] }
      | undefined;
    const pull = workflow.on?.pull_request as { paths?: string[] } | undefined;
    // Les branches Dependabot poussent dans le dépôt : `push` toutes
    // branches + `pull_request` sur ces chemins couvrent les deux formes.
    expect(push?.branches).toContain("**");
    for (const paths of [push?.paths ?? [], pull?.paths ?? []]) {
      expect(paths).toContain("v2/**");
      expect(paths).toContain(".github/workflows/**");
    }
  });
});

describe("garde-fou Archify en CI (spec 011, FR-018)", () => {
  const workflow = lireWorkflow("v2-ci.yml");
  const archify = job(workflow, "archify");

  it("le job archify rejoue le diagnostic sur v2/src avec la baseline versionnée", () => {
    const scripts = (archify.steps ?? []).map((etape) => etape.run ?? "").join("\n");
    expect(scripts).toContain("code-analysis check v2/src");
    expect(scripts).toContain("--baseline .archify/code-analysis-baseline.json");
    expect(scripts).toContain("--fail-on warning");
    expect(scripts).toContain("--new-only");
    // Le checkout CI ne contient que les fichiers suivis : pas de `--compare`
    // vers un dossier `.archify/code-analysis-*/` ignoré (l'option exige un
    // fichier existant, sinon exit 2). Sans comparaison, chaque constat non
    // accepté par la baseline compte comme nouveau et fait échouer le job.
    const commandes = scripts
      .split("\n")
      .filter((ligne) => !ligne.trim().startsWith("#"))
      .join("\n");
    expect(commandes).not.toContain("--compare");
  });

  it("la baseline versionnée existe et n'accepte aucun cycle", () => {
    const baseline = JSON.parse(
      readFileSync(
        new URL("../.archify/code-analysis-baseline.json", racineV2),
        "utf8",
      ),
    ) as { accepted?: { code?: string }[] };
    const codes = (baseline.accepted ?? []).map((entree) => entree.code ?? "");
    expect(codes.length).toBeGreaterThan(0);
    expect(codes.some((code) => code.includes("cycle"))).toBe(false);
  });

  it("les modifications de la baseline ou de l'outil déclenchent la CI", () => {
    const push = workflow.on?.push as
      | { branches?: string[]; paths?: string[] }
      | undefined;
    const pull = workflow.on?.pull_request as { paths?: string[] } | undefined;
    for (const paths of [push?.paths ?? [], pull?.paths ?? []]) {
      expect(paths).toContain(".archify/**");
      expect(paths).toContain(".claude/skills/archify/**");
    }
  });
});
