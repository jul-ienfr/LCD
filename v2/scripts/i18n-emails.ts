/**
 * Vérifie les sections d'e-mails des catalogues invité : mêmes clés que le
 * français, mêmes placeholders, et toutes les catégories de pluriel de la
 * langue présentes. Usage : npx tsx scripts/i18n-emails.ts
 */
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { LOCALES } from "../src/domain/langue.ts";

const DOSSIER = "src/lib/i18n/catalogues/invite";
const SECTIONS = ["emails", "emailsProprietaires", "facturePublique"] as const;

function cles(valeur: unknown, prefixe = ""): string[] {
  if (typeof valeur === "string") return [prefixe];
  if (Array.isArray(valeur)) return valeur.flatMap((v, i) => cles(v, `${prefixe}[${i}]`));
  if (valeur && typeof valeur === "object") {
    return Object.entries(valeur).flatMap(([cle, v]) => cles(v, prefixe ? `${prefixe}.${cle}` : cle));
  }
  return [prefixe];
}

function placeholders(texte: string): string[] {
  return [...texte.matchAll(/\{([a-zA-Z][a-zA-Z0-9_]*)/g)]
    .map((m) => m[1]!)
    .filter((nom) => nom !== "plural" && nom !== "select")
    .sort();
}

function branches(texte: string): string[] {
  if (!/\{\w+,\s*plural,/.test(texte)) return [];
  return [...texte.matchAll(/(?:^|[\s{])(zero|one|two|few|many|other)\s*\{/g)]
    .map((m) => m[1]!)
    .sort();
}

const fichiers = readdirSync(DOSSIER).filter((f) => f.endsWith(".ts") && f !== "index.ts").sort();
const fr = (await import(pathToFileURL(join(DOSSIER, "fr.ts")).href)).fr as Record<
  string,
  Record<string, string>
>;
let problemes = 0;

for (const section of SECTIONS) {
  const reference = fr[section]!;
  for (const fichier of fichiers) {
    const code = fichier.replace(/\.ts$/, "");
    if (code === "fr") continue;
    const nom = code === "zh-CN" ? "zhCN" : code;
    const module = await import(pathToFileURL(join(DOSSIER, fichier)).href);
    const catalogue = module[nom] as
      | Record<string, Record<string, string> | undefined>
      | undefined;
    const emails = catalogue?.[section];
    if (!emails) {
      console.log(`${code}/${section}: section absente`);
      problemes++;
      continue;
    }
    const attendues = Object.keys(reference);
    const presentes = Object.keys(emails);
    const manquantes = attendues.filter((cle) => !(cle in emails));
    const extras = presentes.filter((cle) => !(cle in reference));
    const regles = new Intl.PluralRules(
      LOCALES.find((locale) => locale.code === code)?.intl ?? code,
    );
    // Les compteurs d'e-mails restent petits (voyageurs, jours) : on vérifie
    // les catégories réellement utilisées pour 0 à 30.
    const categoriePluriel = [
      ...new Set([0, 1, 2, 3, 5, 21, 22, 25, 30].map((n) => regles.select(n))),
    ];
    const lignes: string[] = [];
    for (const cle of attendues) {
      const source = reference[cle]!;
      const cible = emails[cle];
      if (typeof cible !== "string" || !cible.trim()) {
        lignes.push(`${cle}: vide`);
        continue;
      }
      const attendus = placeholders(source).join(",");
      const obtenus = placeholders(cible).join(",");
      if (attendus !== obtenus) {
        lignes.push(`${cle}: placeholders fr=[${attendus}] ${code}=[${obtenus}]`);
      }
      const categories = branches(cible);
      if (branches(source).length > 0) {
        for (const categorie of categoriePluriel) {
          if (!categories.includes(categorie)) {
            lignes.push(`${cle}: branche plural « ${categorie} » absente`);
          }
        }
      }
    }
    const total = lignes.length + manquantes.length + extras.length;
    if (total === 0) {
      console.log(`${code}/${section}: OK (${presentes.length} clés)`);
    } else {
      problemes += total;
      console.log(`${code}/${section}: ${total} problème(s)`);
      for (const cle of manquantes) console.log(`  clé absente: ${cle}`);
      for (const cle of extras) console.log(`  clé en trop: ${cle}`);
      for (const ligne of lignes) console.log(`  ${ligne}`);
    }
  }
}

if (problemes > 0) {
  console.error(`\n${problemes} problème(s) dans les sections d'e-mails.`);
  process.exit(1);
}
console.log("\nSections d'e-mails complètes et cohérentes.");
