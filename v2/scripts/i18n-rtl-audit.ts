import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(process.cwd(), "src");
// `app.css` et le CSS critique généré (`css-critique-*.ts`, sortie de
// scripts/extraire-css-critique.mjs) sont des feuilles de style compilées :
// leurs propriétés physiques ne sont pas des utilitaires d'écran à migrer.
const EXCLUS = new Set(["app.css", "globals.css"]);
const EXCLUS_GENERES = /^css-critique-.*\.ts$/;
const PROPRIETES = /\b(margin-left|margin-right|padding-left|padding-right|border-left|border-right|border-top-left-radius|border-top-right-radius|border-bottom-left-radius|border-bottom-right-radius|left|right)\s*:/;
const CLASSES = /\b(ml|mr|pl|pr)-(0|0\.5|1|1\.5|2|2\.5|3|3\.5|4|5|6|7|8|9|10|11|12|14|16|20|24|px|auto)\b|\btext-(left|right)\b|\bborder-(l|r)\b|\bleft-|\bright-|\bfloat-(left|right)\b|\brounded-(l|r)\b|\bdivide-x\b|\bspace-x-/;

function chemins(dossier: string, sortie: string[] = []): string[] {
  if (!existsSync(dossier)) return sortie;
  for (const entree of readdirSync(dossier, { withFileTypes: true })) {
    const chemin = join(dossier, entree.name);
    if (entree.isDirectory()) chemins(chemin, sortie);
    else if (
      /\.(ts|svelte|tsx)$/.test(entree.name) &&
      !EXCLUS.has(entree.name) &&
      !EXCLUS_GENERES.test(entree.name)
    ) sortie.push(chemin);
  }
  return sortie;
}

let occurrences = 0;
const fichiers: string[] = [];
for (const fichier of chemins(ROOT)) {
  const lignes = readFileSync(fichier, "utf8").split(/\r?\n/);
  let fichierOccurrences = 0;
  lignes.forEach((ligne, index) => {
    const lignePropre = ligne.replace(/^\s*(?:\/\/|\/\*|\*)\s?/, "");
    if (CLASSES.test(lignePropre) || PROPRIETES.test(lignePropre)) {
      fichierOccurrences++;
      if (process.argv.includes("--detail")) console.log(`${fichier}:${index + 1}: ${ligne.trim().slice(0, 160)}`);
    }
  });
  if (fichierOccurrences) { fichiers.push(fichier); occurrences += fichierOccurrences; }
}
console.log(`Utilitaires directionnels restants : ${occurrences} ligne(s) dans ${fichiers.length} fichier(s).`);
process.exitCode = occurrences > 0 && process.argv.includes("--strict") ? 1 : 0;
