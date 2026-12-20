/**
 * Parité des catalogues staff : clés manquantes, clés obsolètes et fonctions
 * restantes. Usage : npx tsx scripts/i18n-parite-staff.ts
 */
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const DOSSIER = "src/lib/i18n/catalogues/staff";

function cles(valeur: unknown, prefixe = ""): string[] {
  if (typeof valeur === "string" || typeof valeur === "function") return [prefixe];
  if (Array.isArray(valeur)) return valeur.flatMap((v, i) => cles(v, `${prefixe}[${i}]`));
  if (valeur && typeof valeur === "object") {
    return Object.entries(valeur).flatMap(([cle, v]) => cles(v, prefixe ? `${prefixe}.${cle}` : cle));
  }
  return [prefixe];
}

function compterFonctions(valeur: unknown): number {
  if (typeof valeur === "function") return 1;
  if (Array.isArray(valeur)) return valeur.reduce((total, v) => total + compterFonctions(v), 0);
  if (valeur && typeof valeur === "object") {
    return Object.values(valeur).reduce((total, v) => total + compterFonctions(v), 0);
  }
  return 0;
}

const fichiers = readdirSync(DOSSIER).filter((f) => f.endsWith(".ts") && f !== "index.ts").sort();
const fr = (await import(pathToFileURL(join(DOSSIER, "fr.ts")).href)).fr as Record<string, unknown>;
const reference = new Set(cles(fr));
let manquantesTotal = 0;
let obsoletesTotal = 0;
let fonctionsTotal = 0;

for (const fichier of fichiers) {
  const code = fichier.replace(/\.ts$/, "");
  const nom = code === "zh-CN" ? "zhCN" : code;
  const module = await import(pathToFileURL(join(DOSSIER, fichier)).href);
  const catalogue = module[nom] as Record<string, unknown> | undefined;
  if (!catalogue) { console.log(`${code}: export absent`); manquantesTotal++; continue; }
  const locales = new Set(cles(catalogue));
  const manquantes = [...reference].filter((c) => !locales.has(c));
  const obsoletes = [...locales].filter((c) => !reference.has(c));
  const fonctions = compterFonctions(catalogue);
  manquantesTotal += manquantes.length;
  obsoletesTotal += obsoletes.length;
  fonctionsTotal += fonctions;
  console.log(
    `${code}: ${reference.size - manquantes.length}/${reference.size} clés ` +
      `(${manquantes.length} manquantes, ${obsoletes.length} obsolètes, ${fonctions} fonctions)`,
  );
}

if (manquantesTotal > 0 || obsoletesTotal > 0 || fonctionsTotal > 0) {
  console.error(
    `\n${manquantesTotal} clé(s) staff manquante(s), ${obsoletesTotal} obsolète(s), ` +
      `${fonctionsTotal} fonction(s) restante(s).`,
  );
  process.exit(1);
}
