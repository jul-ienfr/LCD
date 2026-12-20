/**
 * Import du CSV de relecture dans les catalogues (spec 010, T133).
 *
 * Le CSV exporté (`cle;francais;traduction`) revient corrigé par le relecteur.
 * Ce script remplace uniquement les valeurs dont la traduction a changé, en
 * respectant les échappements TypeScript. Simulation par défaut ; `--appliquer`
 * écrit les fichiers.
 *
 * Usage :
 *   npx tsx scripts/i18n-import-csv.ts de            # simulation
 *   npx tsx scripts/i18n-import-csv.ts de --appliquer
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";

const RACINE = "src/lib/i18n/catalogues";
const SOURCE = "exports/i18n";

function champsCsv(texte: string): string[][] {
  const lignes: string[][] = [];
  let ligne: string[] = [];
  let champ = "";
  let entreGuillemets = false;
  const contenu = texte.replace(/^﻿/, "");
  for (let i = 0; i < contenu.length; i++) {
    const c = contenu[i]!;
    if (entreGuillemets) {
      if (c === '"' && contenu[i + 1] === '"') {
        champ += '"';
        i++;
      } else if (c === '"') {
        entreGuillemets = false;
      } else {
        champ += c;
      }
      continue;
    }
    if (c === '"') {
      entreGuillemets = true;
    } else if (c === ";") {
      ligne.push(champ);
      champ = "";
    } else if (c === "\n") {
      ligne.push(champ);
      lignes.push(ligne);
      ligne = [];
      champ = "";
    } else if (c !== "\r") {
      champ += c;
    }
  }
  if (champ || ligne.length > 0) {
    ligne.push(champ);
    lignes.push(ligne);
  }
  return lignes;
}

function valeurLisible(node: ts.StringLiteral | ts.NoSubstitutionTemplateLiteral, source: ts.SourceFile): string {
  return node.text;
}

interface Remplacement {
  debut: number;
  fin: number;
  texte: string;
}

function collecter(
  node: ts.Node,
  chemin: string,
  source: ts.SourceFile,
  index: Map<string, ts.StringLiteral | ts.NoSubstitutionTemplateLiteral>,
): void {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    index.set(chemin, node);
    return;
  }
  if (ts.isObjectLiteralExpression(node)) {
    for (const propriete of node.properties) {
      if (!ts.isPropertyAssignment(propriete)) continue;
      const nom =
        ts.isStringLiteral(propriete.name) || ts.isNumericLiteral(propriete.name)
          ? propriete.name.text
          : propriete.name.getText(source);
      collecter(
        propriete.initializer,
        chemin ? `${chemin}.${nom}` : nom,
        source,
        index,
      );
    }
    return;
  }
  if (ts.isArrayLiteralExpression(node)) {
    node.elements.forEach((element, position) => {
      collecter(element, `${chemin}[${position}]`, source, index);
    });
  }
}

function nomExport(code: string): string {
  return code === "zh-CN" ? "zhCN" : code;
}

function importer(surface: "invite" | "staff", code: string, appliquer: boolean) {
  const csv = join(SOURCE, `${surface}-${code}.csv`);
  if (!existsSync(csv)) return 0;
  const lignes = champsCsv(readFileSync(csv, "utf8"));
  const fichier = join(RACINE, surface, `${code}.ts`);
  const texte = readFileSync(fichier, "utf8");
  const source = ts.createSourceFile(fichier, texte, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);

  let racine: ts.ObjectLiteralExpression | null = null;
  source.forEachChild((node) => {
    if (!ts.isVariableStatement(node)) return;
    for (const declaration of node.declarationList.declarations) {
      if (declaration.name.getText(source) !== nomExport(code)) continue;
      let valeur: ts.Expression | undefined = declaration.initializer;
      if (valeur && ts.isAsExpression(valeur)) valeur = valeur.expression;
      if (valeur && ts.isObjectLiteralExpression(valeur)) racine = valeur;
    }
  });
  if (!racine) {
    console.log(`${surface}/${code}: Racine ${nomExport(code)} introuvable.`);
    return 0;
  }

  const index = new Map<string, ts.StringLiteral | ts.NoSubstitutionTemplateLiteral>();
  collecter(racine, "", source, index);

  const remplacements: Remplacement[] = [];
  for (const [cle, , traduction] of lignes.slice(1)) {
    if (!cle || traduction === undefined || traduction === "") continue;
    const node = index.get(cle);
    if (!node) continue;
    if (valeurLisible(node, source) === traduction) continue;
    remplacements.push({
      debut: node.getStart(source),
      fin: node.getEnd(),
      texte: JSON.stringify(traduction),
    });
  }

  remplacements.sort((a, b) => b.debut - a.debut);
  let resultat = texte;
  for (const remplacement of remplacements) {
    resultat =
      resultat.slice(0, remplacement.debut) +
      remplacement.texte +
      resultat.slice(remplacement.fin);
  }
  if (appliquer && remplacements.length > 0) writeFileSync(fichier, resultat, "utf8");
  return remplacements.length;
}

const arguments_ = process.argv.slice(2);
const appliquer = arguments_.includes("--appliquer");
const locales = arguments_.filter((argument) => !argument.startsWith("-"));
if (locales.length === 0) {
  console.error("Indiquez au moins une locale : de, pl, zh-CN…");
  process.exit(2);
}

let total = 0;
for (const code of locales) {
  const invite = importer("invite", code, appliquer);
  const staff = importer("staff", code, appliquer);
  total += invite + staff;
  console.log(
    `${code}: ${invite + staff} traduction(s) ${appliquer ? "appliquée(s)" : "à appliquer"} (invité ${invite}, staff ${staff})`,
  );
}
if (!appliquer && total > 0) {
  console.log("\nSimulation : relancez avec --appliquer pour écrire les catalogues.");
}
