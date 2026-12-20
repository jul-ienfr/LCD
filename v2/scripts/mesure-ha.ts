/**
 * Mesure de la lecture des états HA (spec 008, T036 / SC-007).
 *
 *   npx tsx scripts/mesure-ha.ts --logements 150 --lectures 1000
 *
 * Mesure en processus, sans réseau réel : une box simulée répond à chaque
 * appel après `--delai-box` ms. Ce qui est prouvé est la propriété du code —
 * une lecture par box, puis le cache par logement — pas la latence d'un
 * matériel donné. Les seuils sont ceux de la spec : cache chaud < 20 ms p95,
 * écran 150 logements < 1,5 s.
 */

import { performance } from "node:perf_hooks";

import { CacheEtatsHa } from "@/domain/ha/cache-etats";
import { lireEtatsParBox } from "@/lib/server/etats-ha-groupes";

function argument(nom: string, defaut: number): number {
  const index = process.argv.indexOf(`--${nom}`);
  if (index === -1) return defaut;
  const valeur = Number(process.argv[index + 1]);
  return Number.isFinite(valeur) && valeur > 0 ? valeur : defaut;
}

const nbLogements = argument("logements", 150);
const nbLectures = argument("lectures", 1000);
const logementsParBox = argument("par-box", 10);
const delaiBoxMs = argument("delai-box", 10);

const nbBox = Math.ceil(nbLogements / logementsParBox);
const groupes = Array.from({ length: nbLogements }, (_, i) => ({
  logementId: `log-${i}`,
  boxId: `box-${Math.floor(i / logementsParBox)}`,
  cibles: ["clim_salon", "hall"],
}));

let appels = 0;
const box = {
  async lire(_boxId: string, cibles: readonly string[]) {
    appels += 1;
    if (delaiBoxMs > 0) {
      await new Promise((resoudre) => setTimeout(resoudre, delaiBoxMs));
    }
    return Object.fromEntries(cibles.map((cible) => [cible, 21]));
  },
  async commander() {},
};

function percentile(valeurs: readonly number[], p: number): number {
  const triees = [...valeurs].sort((a, b) => a - b);
  const index = Math.max(0, Math.ceil(p * triees.length) - 1);
  return triees[index] ?? 0;
}

const cache = new CacheEtatsHa();

const debutEcran = performance.now();
const ecran = await lireEtatsParBox({
  tenantId: "mesure",
  box,
  cache,
  maintenantMs: 0,
  groupes,
});
const dureeEcranMs = performance.now() - debutEcran;
const appelsFroids = appels;

const durees: number[] = [];
for (let i = 0; i < nbLectures; i += 1) {
  const groupe = groupes[i % groupes.length]!;
  const debut = performance.now();
  await lireEtatsParBox({
    tenantId: "mesure",
    box,
    cache,
    maintenantMs: 0,
    groupes: [groupe],
  });
  durees.push(performance.now() - debut);
}

const appelsChauds = appels - appelsFroids;
const resultat = {
  logements: nbLogements,
  boxes: nbBox,
  logementsParBox,
  delaiBoxMs,
  lectures: nbLectures,
  ecranMs: Number(dureeEcranMs.toFixed(2)),
  cacheChaudP50Ms: Number(percentile(durees, 0.5).toFixed(2)),
  cacheChaudP95Ms: Number(percentile(durees, 0.95).toFixed(2)),
  cacheChaudMaxMs: Number(Math.max(...durees).toFixed(2)),
  etatsLus: ecran.etats.size,
  appelsFroids,
  appelsChauds,
  seuils: { cacheP95Ms: 20, ecranMs: 1500 },
};

console.log(JSON.stringify(resultat, null, 2));

const echecs: string[] = [];
if (resultat.etatsLus !== nbLogements) {
  echecs.push(`états lus ${resultat.etatsLus} ≠ ${nbLogements}`);
}
if (resultat.appelsFroids !== nbBox) {
  echecs.push(`appels froids ${resultat.appelsFroids} ≠ ${nbBox} (une lecture par box)`);
}
if (resultat.appelsChauds !== 0) {
  echecs.push(`appels chauds ${resultat.appelsChauds} ≠ 0 (cache 30 s)`);
}
if (resultat.cacheChaudP95Ms >= 20) {
  echecs.push(`cache chaud p95 ${resultat.cacheChaudP95Ms} ms ≥ 20 ms`);
}
if (resultat.ecranMs >= 1500) {
  echecs.push(`écran ${resultat.ecranMs} ms ≥ 1 500 ms`);
}

if (echecs.length > 0) {
  console.error(`MESURE HA ÉCHOUÉE : ${echecs.join(" ; ")}`);
  process.exit(1);
}
console.log("MESURE HA VALIDÉE");
