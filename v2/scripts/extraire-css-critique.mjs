import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const BUILD_CSS_DIR = "build/client/_app/immutable/assets";
const OUT = "src/lib/css-critique-reserver.ts";
const HTML_TMP = process.env.RESERVER_HTML ?? join(process.env.TEMP ?? ".", "reserver.html");

function topLevel(css) {
  const out = [];
  let i = 0;
  while (i < css.length) {
    while (i < css.length && /\s/.test(css[i])) i++;
    if (i >= css.length) break;
    const start = i;
    let depth = 0;
    let seen = false;
    let j = i;
    for (; j < css.length; j++) {
      if (css[j] === "{") { depth++; seen = true; }
      else if (css[j] === "}") { depth--; if (seen && depth === 0) { j++; break; } }
      else if (css[j] === ";" && depth === 0 && !seen) { j++; break; }
    }
    out.push(css.slice(start, j));
    i = j;
  }
  return out;
}

function esc(cls) {
  return "." + cls.replace(/[^a-zA-Z0-9_-]/g, "\\$&");
}

const cssFiles = [];
// find layout css: the largest .css in assets (0.*.css)
import { readdirSync } from "node:fs";
for (const f of readdirSync(BUILD_CSS_DIR)) {
  if (f.endsWith(".css")) cssFiles.push(join(BUILD_CSS_DIR, f));
}
cssFiles.sort((a, b) => readFileSync(b).length - readFileSync(a).length);
const cssPath = process.argv[2] ?? cssFiles[0];
const css = readFileSync(cssPath, "utf8");
const html = readFileSync(HTML_TMP, "utf8");
const classes = new Set();
for (const m of html.matchAll(/class="([^"]+)"/g)) {
  for (const c of m[1].split(/\s+/)) if (c) classes.add(c);
}
// classes generated at runtime by Svelte (hashed) not in HTML class attr? they are.
console.log("css:", cssPath, css.length, "classes in html:", classes.size);

const chunks = topLevel(css);
const kept = [];
for (const ch of chunks) {
  if (ch.startsWith("@font-face")) {
    // Les polices variable pointent sur des fichiers relatifs a l'asset CSS :
    // inlinees dans le HTML, leurs url() casseraient (404 mesure le 2026-12-15).
    // On garde uniquement la police de repli locale (aucune url reseau) ; les
    // faces variable restent dans le stylesheet complet (bloquant, voir hooks).
    if (ch.includes("Inter repli")) kept.push(ch);
    continue;
  }
  if (ch.startsWith("@layer properties") || ch.startsWith("@layer theme") || ch.startsWith("@layer base")) {
    kept.push(ch);
    continue;
  }
  if (ch.startsWith("@layer components")) {
    // Meme filtre que les utilitaires : seules les regles dont un selecteur
    // cite une classe presente dans le HTML de /reserver sont inlinees
    // (2026-12-15 : 22 regles gardees sur 95, ~2,4 Ko au lieu de 10 Ko). Un
    // @supports ou un @media contenant une classe utilisee est garde entier.
    const inner = ch.slice(ch.indexOf("{") + 1, ch.lastIndexOf("}"));
    const inners = topLevel(inner);
    const kIn = inners.filter((inn) => {
      for (const c of classes) if (inn.includes(esc(c))) return true;
      return false;
    });
    const wrapped = "@layer components{" + kIn.join("") + "}";
    kept.push(wrapped);
    console.log("components kept", kIn.length, "/", inners.length, "len", wrapped.length);
    continue;
  }
  if (ch.startsWith("@layer utilities")) {
    const inner = ch.slice(ch.indexOf("{") + 1, ch.lastIndexOf("}"));
    const inners = topLevel(inner);
    const kIn = [];
    let checked = 0;
    for (const inn of inners) {
      checked++;
      // @media print est imbrique dans utilities : on l'exclut aussi la
      // (jamais rendu ecran, verifie par tranche de 466 octets dans le build).
      if (inn.startsWith("@media print")) continue;
      let match = false;
      for (const c of classes) {
        if (inn.includes(esc(c))) { match = true; break; }
      }
      if (match) kIn.push(inn);
    }
    const wrapped = "@layer utilities{" + kIn.join("") + "}";
    kept.push(wrapped);
    console.log("utilities kept", kIn.length, "/", inners.length, "len", wrapped.length);
    continue;
  }
  // Tout le reste (components .ds, mobile-*, mode-lite...) part dans le critique :
  // la variante preload asynchrone a mesure un CLS de 0.34 le 2026-12-15 (FOUC au
  // bascule), donc le critique doit etre complet pour les classes du tunnel.
  // Seuls @media print (jamais rendu ecran) et les keyframes non utilises sont
  // exclus : aucun impact layout ecran.
  if (ch.startsWith("@media print")) continue;
  kept.push(ch);
}
const critical = kept.join("");
console.log("critical len", critical.length, "gzip", gzipSync(Buffer.from(critical)).length, "vs total gzip", gzipSync(Buffer.from(css)).length);
const header = `/**
 * CSS critique de la page reservation (spec 011, T050).
 * Genere par scripts/extraire-css-critique.mjs depuis le HTML de /reserver et
 * le CSS du build : couches properties/theme/base completes, regles de
 * composants et utilitaires Tailwind dont une classe est presente dans le HTML,
 * regles hors couche de app.css (hors @media print) et police de repli locale.
 * Le stylesheet complet est charge en preload puis bascule en stylesheet par
 * /css-differ.js (<noscript> garde la balise bloquante).
 * Regenerer apres un changement de classes sur /reserver.
 */
export const CSS_CRITIQUE_RESERVER = `;
writeFileSync(OUT, header + JSON.stringify(critical) + ";\n", "utf8");
console.log("wrote", OUT);
