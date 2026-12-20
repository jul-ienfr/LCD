import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(process.cwd(), "src");
const MOT = /[ÀÂÄÇÉÈÊËÎÏÔŒÙÛÜŸàâäçéèêëîïôœùûüÿ]|(?:^|\s)(?:le|la|les|des|du|est|sont|avec|pour|dans|sur|aux|une|un|et|ou|de|à|au|en|par|plus|tout|toute|tous|chaque|votre|vos|notre|nos|nous|vous|il|elle|ils|elles|cette|ces|cet)(?=\s)/;
const EXCLUS = /(data\.t|libelle|LIBELLE|Traductions|titre|texte|message|placeholder=|aria-label=|import |from "|const t|const mots|Record<|LIBELLES)/;

function chemins(dossier: string, sortie: string[] = []): string[] {
  if (!existsSync(dossier)) return sortie;
  for (const entree of readdirSync(dossier, { withFileTypes: true })) {
    const chemin = join(dossier, entree.name);
    if (entree.isDirectory()) chemins(chemin, sortie);
    else if (/\.svelte$/.test(entree.name)) sortie.push(chemin);
  }
  return sortie;
}

const parFichier = new Map<string, number>();
for (const fichier of chemins(ROOT)) {
  const lignes = readFileSync(fichier, "utf8").split(/\r?\n/);
  let compte = 0;
  lignes.forEach((ligne) => {
    const texte = ligne.replace(/<[^>]+>/g, " ").replace(/[{}$`]/g, " ");
    if (MOT.test(texte) && !EXCLUS.test(ligne) && texte.trim().length > 3) compte++;
  });
  if (compte >= 3) parFichier.set(fichier, compte);
}
console.log(`Écrans .svelte avec libellés français en dur probables (>= 3 lignes) : ${parFichier.size}`);
for (const [fichier, compte] of [...parFichier.entries()].sort((a, b) => b[1] - a[1])) {
  console.log(compte + "\t" + fichier.replace(process.cwd() + "\\", ""));
}
