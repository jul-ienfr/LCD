import type { RequestEvent } from "@sveltejs/kit";
import { estLangue, estLangueStaff, type Langue } from "@/lib/i18n-public";
import type { LanguePublique } from "@/domain/page-publique";

export const LANGUE_DEFAUT: Langue = "fr";
export const COOKIE_LANGUE = "lcd_langue";

/**
 * Langue servie à une surface staff (espace hôte, prestataire, supervision) :
 * `?lang=` prioritaire, puis cookie, puis fr. Les cinq langues de `LANGUES` ;
 * le néerlandais, publié côté site (FR-015), n'est pas proposé au staff.
 */
export const langueRequete = (event: RequestEvent): Langue => {
  const parametre = event.url.searchParams.get("lang");
  if (estLangueStaff(parametre)) return parametre;

  const cookie = event.cookies.get(COOKIE_LANGUE);
  if (estLangueStaff(cookie)) return cookie;

  return LANGUE_DEFAUT;
};

/**
 * Langue servie à une surface publique (vitrine, réservation, aide, voyageur,
 * widget) : les six langues publiées, néerlandais compris (FR-015). Même ordre
 * de résolution — `?lang=`, cookie, français — et aucune dépendance au
 * JavaScript client : le serveur rend la bonne langue.
 */
export const langueRequetePublique = (event: RequestEvent): LanguePublique => {
  const parametre = event.url.searchParams.get("lang");
  if (estLangue(parametre)) return parametre;

  const cookie = event.cookies.get(COOKIE_LANGUE);
  if (estLangue(cookie)) return cookie;

  return LANGUE_DEFAUT;
};

/** Espaces servis par le staff : cinq langues, néerlandais exclu. */
const PREFIXES_STAFF = [
  "/hote",
  "/presta",
  "/proprio",
  "/commercial",
  "/support",
  "/supervision",
  "/login",
  "/two-factor",
  "/mot-de-passe-oublie",
  "/reinitialiser-mot-de-passe",
];

/**
 * Langue du document pour une requête : celle de la surface effectivement
 * rendue. Un écran staff ne s'annonce pas en néerlandais (il ne le sert pas),
 * une page publique le sert. Sans cela, `<html lang>` pouvait contredire le
 * texte affiché dès qu'un cookie `nl` existait.
 */
export const langueRequeteDocument = (
  event: RequestEvent,
): LanguePublique => {
  const chemin = event.url.pathname;
  const staff = PREFIXES_STAFF.some(
    (prefixe) => chemin === prefixe || chemin.startsWith(`${prefixe}/`),
  );
  return staff ? langueRequete(event) : langueRequetePublique(event);
};
