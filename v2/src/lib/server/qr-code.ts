/**
 * QR code des liens publics (spec 009, US6 / T030).
 *
 * Un seul endroit génère les QR : le guide voyageur (lien signé) et le
 * partage Wi-Fi. La bibliothèque `qrcode` (MIT) produit un PNG en mémoire,
 * sans réseau ni fichier temporaire ; la sortie est une data URL, donc
 * l'image ne quitte jamais le serveur tant que personne ne l'affiche.
 */
import QRCode from "qrcode";

export interface OptionsQr {
  /** Largeur du PNG en pixels (160 à 1 024). */
  largeur?: number;
  /** Marge blanche, en modules (0 à 4). */
  marge?: number;
}

const LARGEUR_MIN = 160;
const LARGEUR_MAX = 1_024;
const MARGE_MAX = 4;

function borne(valeur: number | undefined, defaut: number, min: number, max: number) {
  if (valeur === undefined || !Number.isFinite(valeur)) return defaut;
  return Math.min(max, Math.max(min, Math.round(valeur)));
}

/** Vrai si le contenu mérite un QR : un lien absolu HTTPS ou HTTP local. */
export function lienQrValide(valeur: string): boolean {
  const texte = valeur.trim();
  if (!texte || texte.length > 2_048) return false;
  try {
    const url = new URL(texte);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

/**
 * PNG du QR en data URL. Un contenu qui n'est pas un lien HTTP(S) est refusé
 * plutôt qu'encodé : un QR ne doit pas devenir un support d'injection.
 */
export async function qrCodeDataUrl(
  contenu: string,
  options: OptionsQr = {},
): Promise<string> {
  if (!lienQrValide(contenu)) {
    throw new Error("QR : le contenu doit être une URL HTTP(S).");
  }
  return QRCode.toDataURL(contenu.trim(), {
    width: borne(options.largeur, 240, LARGEUR_MIN, LARGEUR_MAX),
    margin: borne(options.marge, 1, 0, MARGE_MAX),
    errorCorrectionLevel: "M",
  });
}