import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(process.cwd(), "src");
const EXCLUS = new Set(["app.css", "globals.css"]);
const APPLIQUER = process.argv.includes("--appliquer");

/** Équivalents logiques : le sens suit la langue (LTR/RTL) au lieu d'être figé à gauche/droite. */
const REMPLACEMENTS: [RegExp, string][] = [
  [/\btext-left\b/g, "text-start"],
  [/\btext-right\b/g, "text-end"],
  [/\bml-auto\b/g, "ms-auto"],
  [/\bmr-auto\b/g, "me-auto"],
  [/\bml-([0-9.]+|px)\b/g, "ms-$1"],
  [/\bmr-([0-9.]+|px)\b/g, "me-$1"],
  [/\bpl-([0-9.]+|px)\b/g, "ps-$1"],
  [/\bpr-([0-9.]+|px)\b/g, "pe-$1"],
  [/\bborder-r\b/g, "border-e"],
  [/\bborder-l\b/g, "border-s"],
  [/\bborder-r-([0-9]+|2|4|8)\b/g, "border-e-$1"],
  [/\bborder-l-([0-9]+|2|4|8)\b/g, "border-s-$1"],
  [/\bborder-r-\[([^\]]+)\]/g, "border-e-[$1]"],
  [/\bborder-l-\[([^\]]+)\]/g, "border-s-[$1]"],
  [/\brounded-r\b/g, "rounded-e"],
  [/\brounded-l\b/g, "rounded-s"],
  [/\brounded-tr\b/g, "rounded-ee"],
  [/\brounded-tl\b/g, "rounded-ss"],
  [/\brounded-br\b/g, "rounded-es"],
  [/\brounded-bl\b/g, "rounded-se"],
  [/\bfloat-left\b/g, "float-start"],
  [/\bfloat-right\b/g, "float-end"],
  [/\bleft-([0-9]+|full|1\/2|1\/3|2\/3|1\/4|3\/4|px|auto)\b/g, "start-$1"],
  [/\bright-([0-9]+|full|1\/2|1\/3|2\/3|1\/4|3\/4|px|auto)\b/g, "end-$1"],
];

function chemins(dossier: string, sortie: string[] = []): string[] {
  if (!existsSync(dossier)) return sortie;
  for (const entree of readdirSync(dossier, { withFileTypes: true })) {
    const chemin = join(dossier, entree.name);
    if (entree.isDirectory()) chemins(chemin, sortie);
    else if (/\.(ts|svelte|tsx)$/.test(entree.name) && !EXCLUS.has(entree.name)) sortie.push(chemin);
  }
  return sortie;
}

let fichiers = 0;
let lignes = 0;
for (const fichier of chemins(ROOT)) {
  const avant = readFileSync(fichier, "utf8");
  let apres = avant;
  for (const [motif, remplacement] of REMPLACEMENTS) apres = apres.replace(motif, remplacement);
  if (apres !== avant) {
    const compte = apres.split(/\r?\n/).filter((l, i) => l !== avant.split(/\r?\n/)[i]).length;
    fichiers++;
    lignes += compte;
    console.log(`${APPLIQUER ? "OK" : "SIMULATION"} ${fichier} (${compte} ligne(s))`);
    if (APPLIQUER) writeFileSync(fichier, apres, "utf8");
  }
}
console.log(`${fichiers} fichier(s), ${lignes} ligne(s)${APPLIQUER ? "" : " (simulation, --appliquer pour écrire)"}.`);
