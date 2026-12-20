import type { RequestEvent } from "@sveltejs/kit";
import { localesDe, type CodeLocale } from "@/domain/langue";
import type { LanguePublique } from "@/domain/page-publique";
import { COOKIE_LANGUE, resoudreLangue as resoudreRegistre } from "@/lib/i18n/resoudre";
import { PSEUDO_LOCALE } from "@/lib/i18n/pseudo-locale";

export const LANGUE_DEFAUT: CodeLocale = "fr";
export { COOKIE_LANGUE };

const DISPONIBLES_STAFF = localesDe("staff").map((locale) => locale.code) as CodeLocale[];
const DISPONIBLES_PUBLIC = localesDe("invite").map((locale) => locale.code) as CodeLocale[];

/** Recette uniquement : `?lang=en-XA` n'existe pas dans un build de production. */
const pseudoDemande = (event: RequestEvent): boolean =>
  import.meta.env.DEV &&
  event.url.searchParams.get("lang") === PSEUDO_LOCALE;

/**
 * Champs suffisants pour résoudre la langue d'un appel API : les tests de
 * routes appellent parfois le handler avec `{ request }` seulement.
 */
export interface RequeteLangueApi {
  readonly request?: Request;
  readonly url?: URL;
  readonly cookies?: { get(nom: string): string | undefined };
}

/**
 * Langue servie à une surface staff : `?lang=` prioritaire, puis cookie, puis
 * `Accept-Language`, puis fr. Toutes les locales du registre sont acceptées ;
 * les dictionnaires non encore traduits replient sur le français (badge bêta).
 *
 * Tolère une requête partielle (`{ request }` seul) pour les handlers API et
 * leurs tests : l'absence d'URL ou de cookie retombe sur les autres sources.
 */
export const langueRequeteApi = (requete: RequeteLangueApi): CodeLocale => {
  const url = requete.url;
  const pseudo =
    import.meta.env.DEV && url?.searchParams.get("lang") === PSEUDO_LOCALE;
  return pseudo
    ? (PSEUDO_LOCALE as unknown as CodeLocale)
    : resoudreRegistre({
        parametre: url?.searchParams.get("lang") ?? null,
        cookie: requete.cookies?.get(COOKIE_LANGUE) ?? null,
        acceptLanguage: requete.request?.headers?.get?.("accept-language") ?? null,
        disponibles: DISPONIBLES_STAFF,
      });
};

export const langueRequete = (event: RequestEvent): CodeLocale =>
  langueRequeteApi(event);

/**
 * Langue servie à une surface publique (vitrine, réservation, aide, voyageur,
 * widget) : toutes les locales du registre. Même ordre de résolution et aucune
 * dépendance au JavaScript client : le serveur rend la bonne langue.
 */
export const langueRequetePublique = (event: RequestEvent): LanguePublique =>
  pseudoDemande(event)
    ? (PSEUDO_LOCALE as unknown as LanguePublique)
    : resoudreRegistre({
        parametre: event.url.searchParams.get("lang"),
        cookie: event.cookies.get(COOKIE_LANGUE),
        acceptLanguage: event.request?.headers?.get?.("accept-language") ?? null,
        disponibles: DISPONIBLES_PUBLIC,
      });

/** Espaces servis par le staff. */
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
 * rendue. Les deux surfaces servent les 18 locales du registre ; `dir` suit
 * donc la langue réellement affichée, y compris pour le staff.
 */
export const langueRequeteDocument = (
  event: RequestEvent,
): LanguePublique => {
  const chemin = event.url.pathname;
  const staff = PREFIXES_STAFF.some(
    (prefixe) => chemin === prefixe || chemin.startsWith(`${prefixe}/`),
  );
  if (pseudoDemande(event)) return PSEUDO_LOCALE as unknown as LanguePublique;
  return staff ? langueRequete(event) : langueRequetePublique(event);
};
