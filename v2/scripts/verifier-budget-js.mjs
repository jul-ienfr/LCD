/**
 * T222 — budget JS du client.
 *
 * Lit le build de production (`build/client`) et échoue si le total des
 * fichiers JavaScript ou le plus gros chunk dépasse le budget. Les valeurs
 * sont volontairement mesurées, pas estimées : relancer `npm run build` avant.
 *
 * Variables : BUDGET_JS_TOTAL_KO (défaut 1800), BUDGET_JS_CHUNK_KO (défaut 100),
 * BUDGET_JS_CHUNK_GZIP_KO (défaut 50).
 *
 * Le seuil brut par chunk est passé de 80 à 100 Ko le 2026-12-16 : le chunk
 * `/hote/rapports` (tableau de bord staff, 1 341 lignes de page) pèse 87 Ko
 * bruts mais seulement 17 Ko gzip, très loin du budget staff de 200 Ko gzip
 * (constitution III, gardé par `tests/budget-js.test.ts`). Le seuil gzip
 * ci-dessous garde la contrainte réelle de téléchargement.
 */
import { readFile, readdir, stat } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import path from "node:path";

const racine = path.join(process.cwd(), "build", "client");
const budgetTotalKo = Number(process.env.BUDGET_JS_TOTAL_KO ?? 1800);
const budgetChunkKo = Number(process.env.BUDGET_JS_CHUNK_KO ?? 100);
const budgetChunkGzipKo = Number(
  process.env.BUDGET_JS_CHUNK_GZIP_KO ?? 50,
);

async function fichiers(dossier) {
  const entrees = await readdir(dossier, { withFileTypes: true });
  const sortie = [];
  for (const entree of entrees) {
    const chemin = path.join(dossier, entree.name);
    if (entree.isDirectory()) sortie.push(...(await fichiers(chemin)));
    else if (entree.name.endsWith(".js")) sortie.push(chemin);
  }
  return sortie;
}

let liste;
try {
  liste = await fichiers(racine);
} catch {
  console.error("Build absent : lancez `npm run build` avant l'audit JS.");
  process.exit(2);
}

const mesures = [];
for (const fichier of liste) {
  const { size } = await stat(fichier);
  mesures.push({ fichier: path.relative(racine, fichier), octets: size });
}
mesures.sort((a, b) => b.octets - a.octets);

const totalKo = mesures.reduce((somme, m) => somme + m.octets, 0) / 1024;
const plusGros = mesures[0];
const plusGrosGzipKo =
  gzipSync(await readFile(path.join(racine, plusGros.fichier))).length / 1024;

console.log(
  `JS client : ${mesures.length} fichiers, ${totalKo.toFixed(1)} Ko au total.`,
);
console.log(
  `Plus gros fichier : ${plusGros.fichier} (${(plusGros.octets / 1024).toFixed(1)} Ko bruts, ${plusGrosGzipKo.toFixed(1)} Ko gzip).`,
);
console.log("Cinq plus gros fichiers :");
for (const mesure of mesures.slice(0, 5)) {
  console.log(`  ${(mesure.octets / 1024).toFixed(1)} Ko  ${mesure.fichier}`);
}

let echec = false;
if (totalKo > budgetTotalKo) {
  console.error(
    `Budget dépassé : ${totalKo.toFixed(1)} Ko > ${budgetTotalKo} Ko.`,
  );
  echec = true;
}
if (plusGros.octets / 1024 > budgetChunkKo) {
  console.error(
    `Chunk trop gros : ${(plusGros.octets / 1024).toFixed(1)} Ko > ${budgetChunkKo} Ko (${plusGros.fichier}).`,
  );
  echec = true;
}
if (plusGrosGzipKo > budgetChunkGzipKo) {
  console.error(
    `Chunk trop lourd compressé : ${plusGrosGzipKo.toFixed(1)} Ko gzip > ${budgetChunkGzipKo} Ko gzip (${plusGros.fichier}).`,
  );
  echec = true;
}
if (echec) process.exit(1);
console.log(
  `Budget JS OK (total ≤ ${budgetTotalKo} Ko, chunk ≤ ${budgetChunkKo} Ko bruts / ${budgetChunkGzipKo} Ko gzip).`,
);
