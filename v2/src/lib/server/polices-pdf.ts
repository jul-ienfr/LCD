/**
 * Polices Unicode des PDF (guide voyageur) — spec 010.
 *
 * `pdf-lib` n'embarque que les polices standard WinAnsi. Les langues ajoutées
 * (cyrillique, CJK…) exigent une police TrueType/OpenType avec sous-ensemble.
 * Les fichiers sont servis depuis `static/fonts` (OFL, licence incluse).
 *
 * Les écritures arabes et indiennes restent refusées : `pdf-lib` ne fait pas
 * de façonnage complexe (liaisons arabes, conjoints devanagari/bengali). Un
 * PDF y serait illisible ; l'appelant renvoie un message explicite.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import fontkit from "@pdf-lib/fontkit";
import type { PDFDocument, PDFFont } from "pdf-lib";

/** Langues dont l'écriture ne peut pas être rendue correctement par pdf-lib. */
const ECRITURES_NON_RENDUES = new Set(["ar", "ur", "hi", "bn"]);

export class PolicePdfIndisponible extends Error {
  constructor(readonly langue: string) {
    super(`Écriture non rendue par le générateur PDF : ${langue}`);
    this.name = "PolicePdfIndisponible";
  }
}

export function policePdfSupporte(langue: string): boolean {
  return !ECRITURES_NON_RENDUES.has(langue);
}

const cache = new Map<string, Uint8Array>();

function cheminPolice(nom: string): string {
  const candidats = [
    join(process.cwd(), "static", "fonts", nom),
    join(process.cwd(), "build", "client", "fonts", nom),
    join(process.cwd(), "client", "fonts", nom),
  ];
  const trouve = candidats.find((chemin) => existsSync(chemin));
  if (!trouve) {
    throw new Error(
      `Police PDF introuvable : ${nom} (cherchée dans static/fonts et build/client/fonts).`,
    );
  }
  return trouve;
}

function octetsPolice(nom: string): Uint8Array {
  const enCache = cache.get(nom);
  if (enCache) return enCache;
  const octets = new Uint8Array(readFileSync(cheminPolice(nom)));
  cache.set(nom, octets);
  return octets;
}

function policeDe(langue: string): string {
  return langue === "zh-CN" || langue === "ja"
    ? "NotoSansCJKsc-Regular.otf"
    : "NotoSans-Regular.ttf";
}

/** Embarque la police adaptée à la langue, en sous-ensemble. */
export async function embarquerPolicePdf(
  pdf: PDFDocument,
  langue: string,
): Promise<PDFFont> {
  if (!policePdfSupporte(langue)) throw new PolicePdfIndisponible(langue);
  pdf.registerFontkit(fontkit);
  return pdf.embedFont(octetsPolice(policeDe(langue)), { subset: true });
}

/** Facteur de largeur moyenne : les idéogrammes CJK occupent une chasse pleine. */
export function facteurLargeur(langue: string): number {
  return langue === "zh-CN" || langue === "ja" ? 1 : 0.52;
}
