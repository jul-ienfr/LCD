/**
 * PDF du rapport statistique : synthèse globale et tableau par logement.
 *
 * Mise en page simple, A4 portrait, une page par tranche de 28 lignes.
 * Aucune dépendance hors `pdf-lib`.
 */
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { RapportStatistiques } from "@/lib/server/rapport-statistiques";

const LARGEUR = 595;
const HAUTEUR = 842;
const MARGE = 40;
const LIGNE = 18;

function euros(centimes: number | null): string {
  if (centimes === null) return "—";
  return `${(centimes / 100).toFixed(2).replace(".", ",")} €`;
}

function pourcent(valeur: number | null): string {
  return valeur === null ? "—" : `${Math.round(valeur * 100)} %`;
}

function tronquer(texte: string, max: number): string {
  return texte.length <= max ? texte : `${texte.slice(0, max - 1)}…`;
}

export async function genererRapportStatistiquesPdf(
  rapport: RapportStatistiques,
): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const police = await pdf.embedFont(StandardFonts.Helvetica);
  const gras = await pdf.embedFont(StandardFonts.HelveticaBold);
  const encre = rgb(0.1, 0.12, 0.13);
  const doux = rgb(0.35, 0.38, 0.4);
  const accent = rgb(0.05, 0.45, 0.4);
  const bordure = rgb(0.85, 0.86, 0.87);

  let page = pdf.addPage([LARGEUR, HAUTEUR]);
  let y = HAUTEUR - MARGE;

  const entete = () => {
    y = HAUTEUR - MARGE;
    page.drawText("Rapport statistique", {
      x: MARGE,
      y,
      size: 20,
      font: gras,
      color: encre,
    });
    y -= 22;
    page.drawText(rapport.periode.libelle, {
      x: MARGE,
      y,
      size: 11,
      font: police,
      color: doux,
    });
    y -= 30;
    const cartes: ReadonlyArray<readonly [string, string]> = [
      ["Logements", String(rapport.global.logements)],
      ["Nuits vendues", String(rapport.global.nuitsVendues)],
      ["Occupation", pourcent(rapport.global.tauxOccupation)],
      ["CA total", euros(rapport.global.caTotalCentimes)],
      ["Net", euros(rapport.global.netCentimes)],
    ];
    const largeur = (LARGEUR - MARGE * 2) / cartes.length;
    cartes.forEach(([libelle, valeur], index) => {
      const x = MARGE + index * largeur;
      page.drawText(libelle, {
        x,
        y,
        size: 8,
        font: police,
        color: doux,
      });
      page.drawText(valeur, {
        x,
        y: y - 14,
        size: 12,
        font: gras,
        color: encre,
      });
    });
    y -= 40;
    page.drawLine({
      start: { x: MARGE, y },
      end: { x: LARGEUR - MARGE, y },
      thickness: 1,
      color: bordure,
    });
    y -= 18;
    const colonnes = [
      ["Logement", MARGE, 190],
      ["Nuits", MARGE + 200, 45],
      ["Occup.", MARGE + 250, 50],
      ["ADR", MARGE + 305, 60],
      ["CA", MARGE + 370, 70],
      ["Net", MARGE + 445, 70],
    ] as const;
    for (const [libelle, x] of colonnes) {
      page.drawText(libelle, {
        x,
        y,
        size: 8,
        font: gras,
        color: doux,
      });
    }
    y -= 12;
    page.drawLine({
      start: { x: MARGE, y },
      end: { x: LARGEUR - MARGE, y },
      thickness: 0.5,
      color: bordure,
    });
    y -= 6;
  };

  entete();

  for (const ligne of rapport.lignes) {
    if (y < MARGE + 40) {
      page = pdf.addPage([LARGEUR, HAUTEUR]);
      entete();
    }
    page.drawText(tronquer(ligne.logementNom, 30), {
      x: MARGE,
      y,
      size: 9,
      font: police,
      color: encre,
    });
    page.drawText(String(ligne.nuitsVendues), {
      x: MARGE + 200,
      y,
      size: 9,
      font: police,
      color: encre,
    });
    page.drawText(pourcent(ligne.tauxOccupation), {
      x: MARGE + 250,
      y,
      size: 9,
      font: police,
      color: encre,
    });
    page.drawText(euros(ligne.adrCentimes), {
      x: MARGE + 305,
      y,
      size: 9,
      font: police,
      color: encre,
    });
    page.drawText(euros(ligne.caTotalCentimes), {
      x: MARGE + 370,
      y,
      size: 9,
      font: police,
      color: encre,
    });
    page.drawText(euros(ligne.netCentimes), {
      x: MARGE + 445,
      y,
      size: 9,
      font: gras,
      color: ligne.netCentimes < 0 ? rgb(0.7, 0.15, 0.15) : accent,
    });
    y -= LIGNE;
  }

  if (rapport.lignes.length === 0) {
    page.drawText("Aucune donnée sur la période.", {
      x: MARGE,
      y,
      size: 10,
      font: police,
      color: doux,
    });
  }

  return pdf.save();
}
