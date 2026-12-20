/**
 * Contrôle de parité des catalogues invité (spec 010, FR-016).
 * Usage : npx tsx scripts/i18n-parite.ts
 */
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const DOSSIER = "src/lib/i18n/catalogues/invite";

type Json = string | number | boolean | null | Json[] | { [cle: string]: Json };

function diff(a: Json, b: Json, chemin = ""): string[] {
  const sortie: string[] = [];
  if (typeof a === "string") {
    if (typeof b !== "string") sortie.push(`type ${chemin}`);
    else if (!b.trim()) sortie.push(`vide ${chemin}`);
    return sortie;
  }
  if (Array.isArray(a)) {
    if (!Array.isArray(b)) return [`type ${chemin}`];
    if (a.length !== b.length) sortie.push(`taille ${chemin} ${a.length}/${b.length}`);
    for (let i = 0; i < Math.min(a.length, b.length); i++) {
      sortie.push(...diff(a[i], b[i], `${chemin}[${i}].`));
    }
    return sortie;
  }
  if (a && typeof a === "object") {
    if (!b || typeof b !== "object" || Array.isArray(b)) return [`type ${chemin}`];
    const objetB = b as Record<string, Json>;
    for (const [cle, valeur] of Object.entries(a)) {
      if (!(cle in objetB)) sortie.push(`manque ${chemin}${cle}`);
      else sortie.push(...diff(valeur, objetB[cle], `${chemin}${cle}.`));
    }
    for (const cle of Object.keys(objetB)) {
      if (!(cle in (a as Record<string, Json>))) sortie.push(`extra ${chemin}${cle}`);
    }
  }
  return sortie;
}

const fichiers = readdirSync(DOSSIER)
  .filter((f) => f.endsWith(".ts") && f !== "index.ts")
  .sort();

const fr = (await import(pathToFileURL(join(DOSSIER, "fr.ts")).href)).fr as Json;
let total = 0;

for (const fichier of fichiers) {
  const code = fichier.replace(/\.ts$/, "");
  const module = await import(pathToFileURL(join(DOSSIER, fichier)).href);
  const nomExport = code === "zh-CN" ? "zhCN" : code;
  const catalogue = module[nomExport] as Json | undefined;
  if (!catalogue) {
    console.log(`${code}: export « ${code} » introuvable`);
    total++;
    continue;
  }
  const ecarts = diff(fr, catalogue);
  if (ecarts.length) {
    total += ecarts.length;
    console.log(`${code}: ${ecarts.length} écart(s)`);
    for (const e of ecarts.slice(0, 12)) console.log(`  - ${e}`);
  } else {
    console.log(`${code}: OK`);
  }
}

if (total > 0) {
  console.log(`\n${total} écart(s) au total.`);
  process.exit(1);
}
console.log("\nParité complète.");
