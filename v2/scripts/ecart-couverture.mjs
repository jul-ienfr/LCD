/**
 * Mesure l'écart de couverture par fichier (domaine + application), pour la
 * campagne d'objectif 100 % (FR-030).
 *
 * Usage :
 *   npx vitest run --coverage --coverage.reporter=json-summary \
 *     --coverage.thresholds.lines=0 --coverage.thresholds.branches=0 \
 *     --coverage.thresholds.functions=0 --coverage.thresholds.statements=0
 *   node scripts/ecart-couverture.mjs [--fichier <sous-chaîne>] [--top N]
 *
 * Lit `coverage/coverage-summary.json` et affiche, par fichier sous 100 % :
 * lignes, branches et fonctions manquantes, triées du plus gros écart au
 * plus petit. `--fichier` filtre sur une sous-chaîne du chemin.
 */
import { existsSync, readFileSync } from "node:fs";
import { relative } from "node:path";

const chemin = "coverage/coverage-summary.json";
if (!existsSync(chemin)) {
  console.error(
    "coverage/coverage-summary.json absent. Lancer d'abord :\n" +
      "  npx vitest run --coverage --coverage.reporter=json-summary " +
      "--coverage.thresholds.lines=0 --coverage.thresholds.branches=0 " +
      "--coverage.thresholds.functions=0 --coverage.thresholds.statements=0",
  );
  process.exit(1);
}

const args = process.argv.slice(2);
const filtre = args.includes("--fichier")
  ? args[args.indexOf("--fichier") + 1]
  : null;
const top = args.includes("--top") ? Number(args[args.indexOf("--top") + 1]) : 30;

const donnees = JSON.parse(readFileSync(chemin, "utf8"));
const lignes = [];
for (const [fichier, valeurs] of Object.entries(donnees)) {
  if (fichier === "total") continue;
  if (filtre && !fichier.includes(filtre)) continue;
  const manque = (type) => valeurs[type].total - valeurs[type].covered;
  const ecart = {
    fichier: relative(process.cwd(), fichier),
    lignes: manque("lines"),
    branches: manque("branches"),
    fonctions: manque("functions"),
  };
  if (ecart.lignes + ecart.branches + ecart.fonctions > 0) lignes.push(ecart);
}

lignes.sort(
  (a, b) =>
    b.lignes + b.branches + b.fonctions - (a.lignes + a.branches + a.fonctions),
);

const somme = (cle) => lignes.reduce((total, entree) => total + entree[cle], 0);
console.log(
  `${lignes.length} fichier(s) sous 100 % — ${somme("lignes")} lignes, ` +
    `${somme("branches")} branches, ${somme("fonctions")} fonctions manquantes.`,
);
for (const entree of lignes.slice(0, top)) {
  console.log(
    `${String(entree.lignes).padStart(4)}L ${String(entree.branches).padStart(4)}B ` +
      `${String(entree.fonctions).padStart(3)}F  ${entree.fichier}`,
  );
}
