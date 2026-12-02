/**
 * En-têtes de cache des pages HTML servies en SSR (spec 006, FR-028).
 *
 * Principe : seul un contenu public, anonyme et non personnalisé est mis en
 * cache partagé. Dès qu'une requête porte une session, un cookie de langue ou
 * une écriture de cookie, la réponse devient `private, no-store` : jamais de
 * contenu de session derrière un cache partagé (proxy, CDN, service worker
 * d'un autre utilisateur).
 *
 * Les réponses non-HTML (API, assets) ne sont pas touchées, et un en-tête
 * `Cache-Control` déjà posé par la route est respecté tel quel.
 */

export interface PagePubliqueCacheable {
  /** Chemin exact, ou préfixe si `prefixe` vaut true. */
  chemin: string;
  prefixe?: boolean;
  /**
   * `s-maxage` cache partagé (proxy/CDN), en secondes.
   *
   * Le navigateur, lui, revalide toujours (`max-age=0, must-revalidate`) : un
   * HTML vitrine reflète un état serveur qui peut changer d'une requête à
   * l'autre — un mode maintenance qui suspend tout le site ne peut pas rester
   * invisible pendant une minute dans le cache d'un visiteur déjà venu. La
   * revalidation coûte un 304 (ETag déjà posé par SvelteKit), pas un rendu.
   */
  sMaxAge: number;
}

/**
 * Surfaces publiques : contenu vitrine ou documentaire, identique pour tous
 * les visiteurs anonymes. Les pages signées (jetons), les espaces staff,
 * voyageur et prestataire, et le tunnel de réservation en sont volontairement
 * exclus.
 *
 * Le `s-maxage` (CDN) reste long sur le documentaire ; il ne s'applique jamais
 * au navigateur, qui revalide (voir `PagePubliqueCacheable.sMaxAge`). Un mode
 * maintenance actif court-circuite de toute façon le cache : la réponse 503
 * part en `no-store`.
 */
export const PAGES_PUBLIQUES_CACHEABLES: readonly PagePubliqueCacheable[] = [
  // Accueil et sites publiés : prix et disponibilités peuvent bouger.
  { chemin: "/", sMaxAge: 300 },
  { chemin: "/site/", prefixe: true, sMaxAge: 300 },
  // Contenu documentaire : change rarement, tolère un cache plus long.
  { chemin: "/aide", sMaxAge: 3600 },
  { chemin: "/legales", sMaxAge: 3600 },
  { chemin: "/design", sMaxAge: 3600 },
  { chemin: "/developpeurs", sMaxAge: 3600 },
  { chemin: "/tarifs", sMaxAge: 3600 },
];

export function pagePubliqueCacheable(
  chemin: string,
): PagePubliqueCacheable | null {
  for (const page of PAGES_PUBLIQUES_CACHEABLES) {
    if (page.prefixe) {
      const racine = page.chemin.replace(/\/+$/u, "");
      if (chemin === racine || chemin.startsWith(`${racine}/`)) return page;
    } else if (chemin === page.chemin) {
      return page;
    }
  }
  return null;
}

export interface ContexteCacheHtml {
  chemin: string;
  methode: string;
  statut: number;
  /** `Content-Type` de la réponse, tel qu'émis. */
  contentType: string | null;
  /** Une session est attachée à la requête. */
  aSession: boolean;
  /** La requête porte le cookie de langue (rendu personnalisé). */
  aCookieLangue: boolean;
  /** La réponse écrit un cookie (session, panier, jetons). */
  aSetCookie: boolean;
  /** La route a déjà décidé de son cache. */
  cacheControlExistant: string | null;
}

/**
 * Valeur de `Cache-Control` à appliquer, ou `null` pour laisser la réponse
 * inchangée (non-HTML, ou en-tête déjà posé par la route).
 */
export function enteteCacheHtml(contexte: ContexteCacheHtml): string | null {
  const estHtml = (contexte.contentType ?? "")
    .toLowerCase()
    .includes("text/html");
  if (!estHtml) return null;
  if (contexte.cacheControlExistant) return null;

  const personnalise =
    contexte.aSession || contexte.aSetCookie || contexte.aCookieLangue;
  // Une réponse personnalisée, non-GET ou non-200 ne doit jamais atterrir
  // dans un cache partagé.
  if (personnalise || contexte.methode !== "GET" || contexte.statut !== 200) {
    return "private, no-store";
  }

  const page = pagePubliqueCacheable(contexte.chemin);
  if (!page) return "private, no-store";

  // Pas de `stale-while-revalidate` côté navigateur : il servirait une page
  // périmée pendant que la revalidation se fait en arrière-plan, et un site
  // suspendu resterait visible.
  return `public, max-age=0, s-maxage=${page.sMaxAge}, must-revalidate`;
}

/**
 * Un cache partagé ne doit pas servir une page publique à un visiteur porteur
 * d'un cookie de langue : la variante dépend du cookie.
 */
export function cachePublic(cacheControl: string | null): boolean {
  return cacheControl !== null && cacheControl.startsWith("public");
}
