/**
 * Vérifie, sur TOUT le catalogue invité, que chaque traduction conserve les
 * mêmes placeholders ICU que le français et toutes les branches de pluriel
 * de sa langue (cas 0, 1, 2, 3, 5, 21, 22, 25, 30). Couvre les sections
 * d'e-mails comme les écrans (/tarifs, /facture, etc.).
 * Usage : npx tsx scripts/i18n-placeholders.ts
 */
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { LOCALES } from "../src/domain/langue.ts";

const DOSSIER = "src/lib/i18n/catalogues/invite";

function feuilles(valeur: unknown, chemin = ""): [string, string][] {
  if (typeof valeur === "string") return [[chemin, valeur]];
  if (Array.isArray(valeur)) return valeur.flatMap((v, i) => feuilles(v, `${chemin}[${i}]`));
  if (valeur && typeof valeur === "object") {
    return Object.entries(valeur).flatMap(([cle, v]) =>
      feuilles(v, chemin ? `${chemin}.${cle}` : cle),
    );
  }
  return [];
}

/**
 * Placeholders réels d'un message ICU : `{nom}`, `{nom, number}`, … Les
 * littéraux des branches d'un `plural`/`select` (`one {Nuit}`) ne sont pas des
 * placeholders : selon la langue, un libellé peut commencer par une lettre ou
 * par `#`. Seuls les placeholders imbriqués dans ces branches sont collectés.
 */
function placeholders(texte: string): string[] {
  const noms: string[] = [];
  const lire = (debut: number, fin: number): void => {
    let i = debut;
    while (i < fin) {
      const ouvert = texte.indexOf("{", i);
      if (ouvert === -1 || ouvert >= fin) break;
      let profondeur = 0;
      let fermant = -1;
      for (let j = ouvert; j < fin; j++) {
        if (texte[j] === "{") profondeur++;
        else if (texte[j] === "}") {
          profondeur--;
          if (profondeur === 0) {
            fermant = j;
            break;
          }
        }
      }
      if (fermant === -1) break;
      const contenu = texte.slice(ouvert + 1, fermant);
      const select = contenu.match(/^\s*([a-zA-Z][a-zA-Z0-9_]*)\s*,\s*(plural|select)\s*,/);
      if (select) {
        noms.push(select[1]!);
        let k = ouvert + 1 + select[0].length;
        while (k < fermant) {
          const debutBranche = texte.indexOf("{", k);
          if (debutBranche === -1 || debutBranche >= fermant) break;
          let p = 0;
          let finBranche = -1;
          for (let j = debutBranche; j < fermant; j++) {
            if (texte[j] === "{") p++;
            else if (texte[j] === "}") {
              p--;
              if (p === 0) {
                finBranche = j;
                break;
              }
            }
          }
          if (finBranche === -1) break;
          lire(debutBranche + 1, finBranche);
          k = finBranche + 1;
        }
      } else {
        const simple = contenu.match(/^\s*([a-zA-Z][a-zA-Z0-9_]*)/);
        if (simple) noms.push(simple[1]!);
      }
      i = fermant + 1;
    }
  };
  lire(0, texte.length);
  return noms.sort();
}

function branches(texte: string): string[] {
  if (!/\{\w+,\s*plural,/.test(texte)) return [];
  return [...texte.matchAll(/(?:^|[\s{])(zero|one|two|few|many|other)\s*\{/g)]
    .map((m) => m[1]!)
    .sort();
}

const fichiers = readdirSync(DOSSIER).filter((f) => f.endsWith(".ts") && f !== "index.ts").sort();
const fr = (await import(pathToFileURL(join(DOSSIER, "fr.ts")).href)).fr as Json;
type Json = string | number | boolean | null | Json[] | { [cle: string]: Json };
const reference = new Map(feuilles(fr));
let problemes = 0;

for (const fichier of fichiers) {
  const code = fichier.replace(/\.ts$/, "");
  if (code === "fr") continue;
  const nom = code === "zh-CN" ? "zhCN" : code;
  const module = await import(pathToFileURL(join(DOSSIER, fichier)).href);
  const catalogue = module[nom] as Json | undefined;
  if (!catalogue) {
    console.log(`${code}: export « ${code} » introuvable`);
    problemes++;
    continue;
  }
  const regles = new Intl.PluralRules(
    LOCALES.find((locale) => locale.code === code)?.intl ?? code,
  );
  const categoriePluriel = [
    ...new Set([0, 1, 2, 3, 5, 21, 22, 25, 30].map((n) => regles.select(n))),
  ];
  const lignes: string[] = [];
  for (const [chemin, cible] of feuilles(catalogue)) {
    const source = reference.get(chemin);
    if (source === undefined) continue; // la parité des clés est vérifiée ailleurs
    const attendus = placeholders(source).join(",");
    const obtenus = placeholders(cible).join(",");
    if (attendus !== obtenus) {
      lignes.push(`${chemin}: placeholders fr=[${attendus}] ${code}=[${obtenus}]`);
    }
    if (branches(source).length > 0) {
      const categories = branches(cible);
      for (const categorie of categoriePluriel) {
        if (!categories.includes(categorie)) {
          lignes.push(`${chemin}: branche plural « ${categorie} » absente`);
        }
      }
    }
  }
  if (lignes.length === 0) {
    console.log(`${code}: OK`);
  } else {
    problemes += lignes.length;
    console.log(`${code}: ${lignes.length} problème(s)`);
    for (const ligne of lignes.slice(0, 20)) console.log(`  - ${ligne}`);
  }
}

if (problemes > 0) {
  console.error(`\n${problemes} problème(s) de placeholders/pluriels dans le catalogue invité.`);
  process.exit(1);
}
console.log("\nPlaceholders et pluriels conformes sur tout le catalogue invité.");
