import {
  contraste,
  couleurHexValide,
  melangerCouleur,
} from "./apparence/contraste";
import type { IdentiteSite } from "./apparence/noyau";
import { themeOuDefaut } from "./apparence/registre";

// Le type et les validateurs purs vivent dans `apparence/noyau.ts`, sans
// dépendance retour : ce module ne réexporte que la compatibilité historique
// et les fonctions qui dépendent du thème (T032).
export type { IdentiteSite };
export {
  IDENTITE_SANS_MARQUE,
  adresseContactValide,
  emailContactValide,
  nomMarqueValide,
  telephoneContactValide,
  urlLogoValide,
} from "./apparence/noyau";

export { contraste, couleurHexValide, melangerCouleur };

/**
 * Couleur d'accent lisible sur le thème par défaut, en clair comme en sombre.
 * Conservé pour les appels historiques ; la validation d'un thème donné passe
 * par `accentValidePourTheme`.
 */
export function accentContrasteSuffisant(couleur: string): boolean {
  if (!couleurHexValide(couleur)) return false;
  const theme = themeOuDefaut(null);
  const clair =
    contraste(couleur, theme.clair.surface) >= 4.5 &&
    contraste(couleur, theme.clair.fond) >= 4.5;
  const sombreAccent = melangerCouleur(couleur, "#ffffff", 0.45);
  const sombre =
    contraste(sombreAccent, theme.sombre.surface) >= 4.5 &&
    contraste(sombreAccent, theme.sombre.fond) >= 4.5;
  return clair && sombre;
}

export function styleIdentite(accent: string | null): string {
  if (!accent || !couleurHexValide(accent)) return "";
  const fonceClair = melangerCouleur(accent, "#000000", 0.18);
  const douceClair = melangerCouleur(accent, "#ffffff", 0.88);
  const sombreAccent = melangerCouleur(accent, "#ffffff", 0.45);
  const sombreFonce = melangerCouleur(accent, "#ffffff", 0.6);
  const sombreDouce = melangerCouleur(accent, "#0b0e14", 0.82);
  const css = (a: string, f: string, d: string) =>
    `--accent:${a};--accent-fonce:${f};--accent-douce:${d};`;
  return [
    `:root:root{${css(accent, fonceClair, douceClair)}}`,
    `@media (prefers-color-scheme: dark){:root:root:not(.theme-clair){${css(sombreAccent, sombreFonce, sombreDouce)}}}`,
    `:root:root.theme-sombre{${css(sombreAccent, sombreFonce, sombreDouce)}}`,
  ].join("");
}
