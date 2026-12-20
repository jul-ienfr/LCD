/**
 * Export CSV des chaînes pour relecture native (spec 010, T133).
 *
 * Un fichier par surface et par locale non française, colonnes
 * `cle;francais;traduction`. Les clés sont les chemins pointés du catalogue
 * (`section.sousSection.cle`) ; le français sert de référence au relecteur.
 *
 * Usage :
 *   npx tsx scripts/i18n-export-csv.ts            # toutes les locales
 *   npx tsx scripts/i18n-export-csv.ts de pl      # locales choisies
 */
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const RACINE = "src/lib/i18n/catalogues";
const SORTIE = "exports/i18n";

type Json = string | Json[] | { [cle: string]: Json };

function aplatir(valeur: Json, prefixe = ""): [string, string][] {
  if (typeof valeur === "string") return [[prefixe, valeur]];
  if (Array.isArray(valeur)) {
    return valeur.flatMap((entree, index) =>
      aplatir(entree, `${prefixe}[${index}]`),
    );
  }
  return Object.entries(valeur).flatMap(([cle, entree]) =>
    aplatir(entree, prefixe ? `${prefixe}.${cle}` : cle),
  );
}

function echapper(valeur: string): string {
  return /[;"\n\r]/.test(valeur)
    ? `"${valeur.replace(/"/g, '""')}"`
    : valeur;
}

function nomExport(code: string): string {
  return code === "zh-CN" ? "zhCN" : code;
}

async function exporter(surface: "invite" | "staff", code: string) {
  const dossier = join(RACINE, surface);
  const fr = (await import(pathToFileURL(join(dossier, "fr.ts")).href)).fr as Json;
  const module = await import(
    pathToFileURL(join(dossier, `${code}.ts`)).href
  );
  const catalogue = module[nomExport(code)] as Json | undefined;
  if (!catalogue) {
    console.log(`${surface}/${code} : catalogue absent`);
    return 0;
  }
  const reference = new Map(aplatir(fr));
  const traductions = new Map(aplatir(catalogue));
  const lignes = ["cle;francais;traduction"];
  for (const [cle, francais] of reference) {
    const traduction = traductions.get(cle) ?? "";
    lignes.push(
      [echapper(cle), echapper(francais), echapper(traduction)].join(";"),
    );
  }
  mkdirSync(SORTIE, { recursive: true });
  const fichier = join(SORTIE, `${surface}-${code}.csv`);
  writeFileSync(fichier, `﻿${lignes.join("\r\n")}\r\n`, "utf8");
  return reference.size;
}

const demandees = process.argv.slice(2).filter((argument) => !argument.startsWith("-"));
const locales = demandees.length
  ? demandees
  : readdirSync(join(RACINE, "invite"))
      .filter((fichier) => fichier.endsWith(".ts") && fichier !== "index.ts" && fichier !== "fr.ts")
      .map((fichier) => fichier.replace(/\.ts$/, ""))
      .sort();

for (const code of locales) {
  const invite = await exporter("invite", code);
  const staff = await exporter("staff", code);
  console.log(`${code}: invité ${invite} clés, staff ${staff} clés`);
}
console.log(`\nFichiers écrits dans ${SORTIE}/.`);
