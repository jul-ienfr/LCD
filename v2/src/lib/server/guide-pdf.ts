/**
 * Génération du PDF du guide voyageur — spec 009 / 010.
 *
 * Fonction pure côté rendu : aucune lecture base ni session. La route fournit
 * les sections déjà résolues dans la langue du guide ; les libellés viennent
 * du catalogue invité et la police Unicode est choisie selon l'écriture.
 */
import { PDFDocument, rgb, type PDFFont } from "pdf-lib";
import type { SectionGuide } from "@/domain/guide-voyageur";
import { langueInfo } from "@/domain/langue";
import { couperLignes } from "@/domain/guide-export";
import { catalogueInvite } from "@/lib/i18n/catalogues/invite";
import { embarquerPolicePdf, facteurLargeur } from "./polices-pdf";

const LARGEUR = 595.28;
const HAUTEUR = 841.89;
const MARGE = 50;
const LARGEUR_TEXTE = LARGEUR - MARGE * 2;

export interface SectionGuidePdf {
  section: SectionGuide;
  titre?: string;
  corps?: string;
}

export interface EntreeGuidePdf {
  nomLogement: string;
  code: string;
  langue: string;
  sections: readonly SectionGuidePdf[];
}

export async function genererGuidePdf(
  entree: EntreeGuidePdf,
): Promise<Uint8Array> {
  const t = catalogueInvite(entree.langue).voyageur;
  const pdf = await PDFDocument.create();
  const police = await embarquerPolicePdf(pdf, entree.langue);
  const facteur = facteurLargeur(entree.langue);
  let page = pdf.addPage([LARGEUR, HAUTEUR]);
  let y = HAUTEUR - MARGE;

  const ecrire = (
    texte: string,
    options: { taille?: number; espaceApres?: number } = {},
  ) => {
    const taille = options.taille ?? 11;
    const lignes = couperLignes(
      texte,
      Math.max(1, Math.floor(LARGEUR_TEXTE / (taille * facteur))),
    );
    for (const ligne of lignes) {
      if (y < MARGE + taille + 4) {
        page = pdf.addPage([LARGEUR, HAUTEUR]);
        y = HAUTEUR - MARGE;
      }
      dessiner(page, police, ligne, MARGE, y, taille);
      y -= taille + 4;
    }
    y -= options.espaceApres ?? 6;
  };

  ecrire(t.guideLogement, { taille: 20, espaceApres: 2 });
  ecrire(`${entree.nomLogement} · ${entree.code}`, {
    taille: 12,
    espaceApres: 2,
  });
  ecrire(`${t.langue} : ${langueInfo(entree.langue).nom}`, {
    taille: 9,
    espaceApres: 18,
  });

  if (entree.sections.length === 0) {
    ecrire(t.guideACompleter, { taille: 11 });
  }
  for (const { section, titre, corps } of entree.sections) {
    // Le catalogue n'a pas de clé `wifi` : ce libellé technique reste « WiFi »
    // dans toutes les langues, les autres viennent du catalogue.
    const libelles: Record<SectionGuide, string> = {
      arrivee: t.arrivee,
      wifi: "WiFi",
      sejour: t.sejour,
      depart: t.depart,
      urgence: t.urgence,
    };
    ecrire(libelles[section], { taille: 14, espaceApres: 2 });
    if (titre) ecrire(titre, { taille: 12 });
    if (corps) ecrire(corps, { taille: 10, espaceApres: 14 });
  }

  return pdf.save();
}

function dessiner(
  page: ReturnType<PDFDocument["addPage"]>,
  police: PDFFont,
  texte: string,
  x: number,
  y: number,
  taille: number,
): void {
  page.drawText(texte, {
    x,
    y,
    size: taille,
    font: police,
    color: rgb(0.1, 0.1, 0.1),
  });
}
