/**
 * Mesure la couverture d'UN fichier source et affiche précisément ce qui
 * manque (lignes, fonctions, branches), pour la campagne 100 % (FR-030).
 *
 * Usage :
 *   node scripts/couverture-un-fichier.mjs <chemin src relatif> [motif de test...]
 *
 * Exemple :
 *   node scripts/couverture-un-fichier.mjs src/domain/inventaire.ts
 *   node scripts/couverture-un-fichier.mjs src/domain/inventaire.ts tests/domain/inventaire-bords.test.ts
 *
 * Sans motif de test, lance toute la suite (lent). Préférez passer les
 * fichiers de test concernés.
 *
 * Code de sortie : 0 si 100 % (lignes, branches, fonctions, instructions),
 * 1 sinon.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const [cible, ...motifsTest] = process.argv.slice(2);
if (!cible) {
  console.error(
    "Usage : node scripts/couverture-un-fichier.mjs <chemin src relatif> [motif de test...]",
  );
  process.exit(2);
}

const cibleAbsolue = resolve(cible).replace(/\\/g, "/");
const cibleGlob = cible.replace(/\\/g, "/");
const dossier = mkdtempSync(join(tmpdir(), "cov-1f-"));
const args = [
  resolve("node_modules/vitest/vitest.mjs"),
  "run",
  ...motifsTest,
  "--coverage",
  `--coverage.include=${cibleGlob}`,
  "--coverage.reporter=json",
  `--coverage.reportsDirectory=${dossier}`,
  "--coverage.thresholds.lines=0",
  "--coverage.thresholds.branches=0",
  "--coverage.thresholds.functions=0",
  "--coverage.thresholds.statements=0",
  "--reporter=dot",
  "--maxWorkers=2",
];

const execution = spawnSync(process.execPath, args, {
  stdio: ["ignore", "inherit", "inherit"],
});

const cheminJson = join(dossier, "coverage-final.json");
if (!existsSync(cheminJson)) {
  console.error("\nRapport de couverture absent : la suite de tests a échoué.");
  rmSync(dossier, { recursive: true, force: true });
  process.exit(1);
}

const donnees = JSON.parse(readFileSync(cheminJson, "utf8"));
const normaliser = (chemin) =>
  resolve(chemin).replace(/\\/g, "/").toLowerCase();
const entree =
  Object.entries(donnees).find(
    ([fichier]) => normaliser(fichier) === normaliser(cible),
  ) ?? Object.entries(donnees).find(([fichier]) => normaliser(fichier).endsWith(`/${cible.replace(/\\/g, "/").toLowerCase()}`));
rmSync(dossier, { recursive: true, force: true });

if (!entree) {
  console.error(
    `\n${cible} n'apparaît pas dans le rapport : il n'est pas couvert par le périmètre, ou aucun test ne l'importe.`,
  );
  process.exit(1);
}

const [, valeurs] = entree;
const lignesManquees = [
  ...new Set(
    Object.entries(valeurs.s)
      .filter(([, compte]) => compte === 0)
      .map(([cle]) => valeurs.statementMap[cle].start.line),
  ),
].sort((a, b) => a - b);

const fonctionsManquees = Object.entries(valeurs.f)
  .filter(([, compte]) => compte === 0)
  .map(([cle]) => ({
    nom: valeurs.fnMap[cle].name,
    ligne: valeurs.fnMap[cle].decl.start.line,
  }));

const branchesManquees = [
  ...new Set(
    Object.entries(valeurs.b)
      .flatMap(([cle, comptes]) =>
        comptes
          .map((compte, index) => ({ compte, index }))
          .filter(({ compte }) => compte === 0)
          .map(
            ({ index }) =>
              `${valeurs.branchMap[cle].type} L${valeurs.branchMap[cle].loc.start.line} (voie ${index})`,
          ),
      ),
  ),
].sort();

const total = (cle) => Object.values(valeurs[cle]).length;
const couverts = (cle) =>
  Object.values(valeurs[cle]).filter((compte) => compte > 0).length;

const resume = [
  ["lignes", "s"],
  ["fonctions", "f"],
].map(([nom, cle]) => `${nom} ${couverts(cle)}/${total(cle)}`);

let branchesCouvertes = 0;
let branchesTotales = 0;
for (const comptes of Object.values(valeurs.b)) {
  for (const compte of comptes) {
    branchesTotales += 1;
    if (compte > 0) branchesCouvertes += 1;
  }
}
resume.push(`branches ${branchesCouvertes}/${branchesTotales}`);

const parfait =
  lignesManquees.length === 0 &&
  fonctionsManquees.length === 0 &&
  branchesManquees.length === 0 &&
  couverts("s") === total("s") &&
  couverts("f") === total("f") &&
  branchesCouvertes === branchesTotales;
console.log(`\n--- ${cible}`);
console.log(`  ${resume.join(" · ")}`);
if (lignesManquees.length) {
  console.log(`  lignes non couvertes : ${lignesManquees.join(", ")}`);
}
if (fonctionsManquees.length) {
  console.log(
    `  fonctions non couvertes : ${fonctionsManquees
      .map((f) => `${f.nom} (L${f.ligne})`)
      .join(", ")}`,
  );
}
if (branchesManquees.length) {
  console.log(`  branches non couvertes : ${branchesManquees.join(", ")}`);
}
console.log(parfait ? "  → 100 % atteint." : "  → couverture incomplète.");

process.exit(parfait ? 0 : 1);
