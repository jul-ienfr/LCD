import { brotliCompressSync, gzipSync } from "node:zlib";
import { building } from "$app/env";
import type { RequestEvent } from "@sveltejs/kit";
import type { Handle, HandleServerError } from "@sveltejs/kit/hooks";
import { svelteKitHandler } from "better-auth/svelte-kit";
import { auth } from "@/lib/server/auth";
import { lireApercu } from "@/lib/server/apercu";
import {
  doitValiderEnProduction,
  resumeConstats,
  validerEnvironnementProduction,
} from "@/lib/server/env-production";
import { demarrerPlanificateurFournisseurs } from "@/lib/server/fournisseur-scheduler";
import { demarrerPlanificateurIcs } from "@/lib/server/ics-scheduler";
import { brancherPersistanceJournaux } from "@/lib/server/journaux";
import { demarrerPlanificateurExploitation } from "@/lib/server/planificateur-exploitation";
import { genererRequestId } from "@/lib/server/logger";
import {
  brancherContexteJournal,
  enrichirContexte,
  executerAvecContexte,
} from "@/lib/server/contexte-requete";
import { logErreur } from "@/lib/logger";
import { dirDe } from "@/domain/langue";
import {
  COOKIE_LANGUE,
  langueRequeteApi,
  langueRequeteDocument,
  langueRequetePublique,
} from "@/lib/server/langue";
import { traductionsApiInterne } from "@/lib/i18n-api-interne";
import { cachePublic, enteteCacheHtml } from "@/lib/server/cache-http";
import {
  corpsErreurApi,
  doitNormaliserErreurApi,
  entetesErreurApi,
} from "@/lib/server/api-erreurs";
import { tenantEnLectureSeule } from "@/lib/server/lecture-seule";
import { doitBloquerEcriture } from "@/domain/lecture-seule";
import { doitFermerModule, moduleDeChemin } from "@/domain/modules-tenant";
import { flagsTenant } from "@/lib/server/modules-tenant";
import { doitSuspendreMaintenance } from "@/domain/maintenance";
import { lireMaintenance } from "@/lib/server/maintenance";
import { pageMaintenance } from "@/lib/server/page-maintenance";
import { apparencePourRequete } from "@/lib/server/apparence";
import { estSuperAdmin } from "@/lib/server/session";
import {
  creerRegistreAntiDoublon,
  empreinteSoumission,
} from "@/lib/server/anti-doublon";
import { CSS_CRITIQUE_RESERVER } from "@/lib/css-critique-reserver";

const estRessource = (chemin: string): boolean =>
  chemin.startsWith("/_app/") ||
  chemin === "/favicon.svg" ||
  chemin === "/robots.txt";

const cheminsPrives = [
  "/hote",
  "/hote/",
  "/login",
  "/two-factor",
  "/presta",
  "/presta/",
  "/proprio",
  "/proprio/",
  "/commercial",
  "/commercial/",
  "/support",
  "/support/",
  "/facture/",
  "/voyageur",
  "/voyageur/",
  "/api/",
];

/**
 * Le CSP des pages est posé par SvelteKit (`csp` dans `vite.config.ts`), avec
 * un nonce pour les scripts inline. On ne le réécrit pas ici, sous peine de
 * supprimer ce nonce. Seul le widget, qui doit être embarquable, a sa propre
 * politique.
 */
const entetesSecurite = (chemin: string): Record<string, string> => {
  const entetes: Record<string, string> = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy":
      "camera=(), microphone=(), geolocation=(), payment=()",
  };
  if (cheminsPrives.some((prefixe) => chemin.startsWith(prefixe))) {
    entetes["X-Robots-Tag"] = "noindex, nofollow, noarchive";
  }
  return entetes;
};

const cheminWidget = (chemin: string): boolean =>
  chemin === "/api/widget" || chemin.startsWith("/api/widget/");

/**
 * Compression du corps HTML dynamique (spec 011, T050).
 *
 * Les assets immuables sont pré-compressés par adapter-node (.br/.gz), mais
 * le HTML SSR partait sans compression : sur /reserver, 159 Ko non compressés
 * coûtaient le délai LCP simulé le plus long (Lighthouse :
 * `usesCompression:false`, 106 907 octets gaspillés). On compresse les
 * réponses HTML 200 en brotli (repli gzip), sans toucher au contenu ni aux
 * en-têtes de cache existants. `Vary: Accept-Encoding` est ajouté pour que
 * les caches partagés ne servent pas une variante compressée à un client
 * qui ne l'accepte pas.
 */
const compressionHtml = (
  acceptEncoding: string | null,
): "br" | "gzip" | null => {
  if (!acceptEncoding) {
    // Navigation HTTP/1.1 : Chromium n'envoie aucun Accept-Encoding explicite
    // (negociation implicite). On compresse quand meme en brotli : un client
    // HTTP/1.1 standard sait le decoder, et ne pas le faire optait pour
    // 159 Ko non compresses sur /reserver (LCP simule 2,78 s).
    return "br";
  }
  const propose = acceptEncoding
    .split(",")
    .map((partie) => partie.trim().toLowerCase().split(";")[0] ?? "")
    .filter(Boolean);
  if (propose.includes("br")) return "br";
  if (propose.includes("gzip")) return "gzip";
  if (propose.includes("identity")) return null;
  return "br";
};

const compresserHtml = async (
  corps: ReadableStream<Uint8Array> | null,
  acceptEncoding: string | null,
): Promise<{ corps: Uint8Array | null; encodage: "br" | "gzip" | null }> => {
  if (!corps) return { corps: null, encodage: null };
  const encodage = compressionHtml(acceptEncoding);
  if (!encodage) return { corps: null, encodage: null };
  const reader = corps.getReader();
  const bufs: Uint8Array[] = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) bufs.push(value);
  }
  const brut = Buffer.concat(bufs);
  return {
    corps: encodage === "br" ? brotliCompressSync(brut) : gzipSync(brut),
    encodage,
  };
};

/**
 * FR-040 : une même soumission de formulaire rejouée dans la fenêtre courte
 * n'exécute pas deux fois l'action. Le registre est en mémoire du processus :
 * il couvre le double clic et le rejeu réseau, pas une seconde machine.
 */
// La fenêtre couvre le double clic et le rejeu réseau immédiat. Elle reste
// courte pour ne pas écarter une correction légitime reparts après lecture
// du résultat de l'action précédente.
const antiDoublon = creerRegistreAntiDoublon({ fenetreMs: 900 });
const TAILLE_MAX_CHAMPS_ANTI_DOUBLON = 64 * 1024;

/**
 * Chemins dont une soumission rejouée est sans danger : authentification et
 * consentement. Se connecter, saisir un code 2FA ou demander un changement de
 * mot de passe est idempotent côté données, et une seconde tentative dans la
 * fenêtre courte est un usage normal (déconnexion/reconnexion, mot de passe
 * retapé, second appareil) ; les filtrer laissait l'utilisateur sur
 * `/login?doublon=1` sans session, alors que la première tentative avait réussi
 * ailleurs.
 *
 * Le consentement de suivi ne fait que poser un cookie, avec le même état pour
 * deux envois successifs. Sans session, l'auteur d'une soumission est l'adresse
 * cliente, partagée derrière une box ou un opérateur : deux visiteurs distincts
 * qui choisissent dans la même fenêtre courte voyaient le second choix écarté,
 * sans consentement enregistré.
 */
const CHEMINS_REJOUABLES = [
  "/login",
  "/logout",
  "/two-factor",
  "/mot-de-passe-oublie",
  "/reinitialiser-mot-de-passe",
  "/consentement",
];

const estCheminRejouable = (chemin: string): boolean =>
  CHEMINS_REJOUABLES.some(
    (prefixe) => chemin === prefixe || chemin.startsWith(`${prefixe}/`),
  );

async function reponseDoublon(
  event: RequestEvent,
): Promise<Response | null> {
  if (event.request.method !== "POST") return null;
  const chemin = event.url.pathname;
  if (
    chemin.startsWith("/api/") ||
    chemin.startsWith("/preview/") ||
    chemin.startsWith("/_app/") ||
    estCheminRejouable(chemin)
  ) {
    return null;
  }
  const contentType = event.request.headers.get("content-type") ?? "";
  if (!/^application\/(x-www-form-urlencoded|multipart\/form-data)/i.test(contentType)) {
    return null;
  }

  const taille = Number(event.request.headers.get("content-length") ?? "");
  const champs: Array<readonly [string, string]> = [];
  // Un envoi de fichier volumineux n'est pas relu : sa clé se limite au
  // chemin et à l'action, ce qui suffit à bloquer un second clic immédiat.
  if (Number.isFinite(taille) && taille <= TAILLE_MAX_CHAMPS_ANTI_DOUBLON) {
    try {
      const donnees = await event.request.clone().formData();
      for (const [nom, valeur] of donnees) {
        if (typeof valeur === "string") champs.push([nom, valeur]);
      }
    } catch {
      return null;
    }
  }

  let utilisateur = event.locals.session?.user.id ?? "";
  if (!utilisateur) {
    try {
      utilisateur = event.getClientAddress();
    } catch {
      utilisateur = "inconnu";
    }
  }
  const action =
    [...event.url.searchParams.keys()].find((cle) => cle.startsWith("/")) ?? "";

  const empreinte = empreinteSoumission({
    utilisateur,
    chemin,
    action,
    champs,
  });
  if (antiDoublon.enregistrer(empreinte)) return null;

  const retour = new URL(event.url);
  if (action) retour.searchParams.delete(action);
  retour.searchParams.set("doublon", "1");
  return new Response(null, {
    status: 303,
    headers: {
      location: `${retour.pathname}${retour.search}`,
      "cache-control": "no-store",
    },
  });
}

export const init = async () => {
  // Un déploiement réel (production + HTTPS) refuse de démarrer sur un secret
  // de développement, une URL non sécurisée ou un stockage non persistant.
  if (doitValiderEnProduction(process.env)) {
    const constats = validerEnvironnementProduction(process.env);
    const erreurs = constats.filter((constat) => constat.niveau === "erreur");
    if (erreurs.length > 0) {
      throw new Error(
        `Environnement de production invalide :\n${resumeConstats(constats)}`,
      );
    }
    for (const constat of constats) {
      if (constat.niveau === "avertissement") {
        console.warn(`[env] ${constat.variable} : ${constat.message}`);
      }
    }
  }
  // FR-016 : les lignes de journal sont persistées (best-effort) avant le
  // démarrage des planificateurs — leurs lignes de démarrage doivent déjà
  // être consultables depuis la supervision.
  brancherPersistanceJournaux();
  // FR-021 : chaque ligne de journal (stdout + table) porte l'identifiant de
  // la requête qui l'a produite, sans que les appelants le répètent.
  brancherContexteJournal();
  demarrerPlanificateurIcs();
  demarrerPlanificateurFournisseurs();
  demarrerPlanificateurExploitation();
};

const traiterRequete: Handle = async ({ event, resolve }) => {
  const requestId = event.locals.requestId;

  if (!building && !estRessource(event.url.pathname)) {
    const session = await auth.api.getSession({
      headers: event.request.headers,
    });
    event.locals.session = session as App.Locals["session"];
    // FR-021 : une fois la session connue, le contexte ambiant porte aussi le
    // tenant et l'acteur — les lignes de journal de la requête les ont sans
    // les répéter à chaque appel.
    if (event.locals.session) {
      enrichirContexte({
        tenantId: event.locals.session.user.tenantId,
        acteur: event.locals.session.user.id,
      });
    }
  }

  // FR-017 : mode maintenance global. La suspension précède tout routage :
  // le super-admin (et les sondes, crons, webhooks, la connexion) restent
  // joignables pour constater, corriger et rouvrir sans redéploiement.
  if (!building && !estRessource(event.url.pathname)) {
    const etatMaintenance = await lireMaintenance();
    if (
      doitSuspendreMaintenance({
        chemin: event.url.pathname,
        actif: etatMaintenance.actif,
        superAdmin: estSuperAdmin(event.locals.session),
      })
    ) {
      // Les clients machine (API partenaires) reçoivent un 503 JSON, pas une
      // page HTML : le code et le corps disent la même chose.
      if (event.url.pathname.startsWith("/api/")) {
        return new Response(
          JSON.stringify({
            error: {
              code: "MAINTENANCE",
              message:
                etatMaintenance.message ??
                "Le service est en maintenance ; réessayez dans quelques minutes.",
            },
          }),
          {
            status: 503,
            headers: {
              "content-type": "application/json; charset=utf-8",
              "retry-after": "120",
              "cache-control": "no-store",
              "x-request-id": requestId,
            },
          },
        );
      }
      const { apparence } = await apparencePourRequete(event);
      return new Response(
        pageMaintenance({
          etat: etatMaintenance,
          apparence,
          langue: langueRequetePublique(event),
          requestId,
        }),
        {
          status: 503,
          headers: {
            "content-type": "text/html; charset=utf-8",
            "retry-after": "120",
            "cache-control": "no-store",
            "x-request-id": requestId,
            ...entetesSecurite(event.url.pathname),
          },
        },
      );
    }
  }

  // SC-011 : un module désactivé par le super-admin ferme réellement ses
  // écrans staff. La règle est pure (`@/domain/modules-tenant`) ; ici on ne
  // fait que choisir la forme du refus — 403 JSON pour une route API, retour au
  // tableau de bord avec un motif pour une page. Aucun flag écrit = rien de
  // fermé, et les chemins de sécurité/réglages restent toujours ouverts.
  if (event.locals.session && !building) {
    const ferme = doitFermerModule({
      chemin: event.url.pathname,
      flags: await flagsTenant(event.locals.session.user.tenantId),
      superAdmin: estSuperAdmin(event.locals.session),
    });
    if (ferme) {
      if (event.url.pathname.startsWith("/api/")) {
        // Deux contrats d'erreur coexistent : l'API partenaires v1 documente
        // `{ erreur: { code, message } }` (OpenAPI, `erreurApi`), les autres
        // routes `/api/*` `{ error: { … } }` comme la maintenance. On suit le
        // contrat de la route appelée plutôt que d'en imposer un troisième.
        const enveloppe = event.url.pathname.startsWith("/api/v1/")
          ? {
              erreur: {
                code: "MODULE_DESACTIVE",
                message: traductionsApiInterne(langueRequeteApi(event))
                  .moduleApiDesactive,
              },
              requestId,
            }
          : {
              error: {
                code: "MODULE_DESACTIVE",
                message:
                  "Ce module est désactivé pour cet espace. Contactez l'administrateur de la plateforme.",
              },
              requestId,
            };
        return new Response(JSON.stringify(enveloppe), {
          status: 403,
          headers: {
            "content-type": "application/json; charset=utf-8",
            "cache-control": "no-store",
            "x-request-id": requestId,
          },
        });
      }
      return new Response(null, {
        status: 303,
        headers: {
          location: `/hote?moduleFerme=${encodeURIComponent(
            moduleDeChemin(event.url.pathname) ?? "",
          )}`,
          "cache-control": "no-store",
        },
      });
    }
  }

  if (
    event.locals.session &&
    event.request.method !== "GET" &&
    !event.url.pathname.startsWith("/preview/") &&
    !event.url.pathname.startsWith("/api/auth/")
  ) {
    const apercu = lireApercu(event, event.locals.session);
    if (apercu) {
      return new Response(null, {
        status: 303,
        headers: { location: "/preview/lecture-seule" },
      });
    }
  }

  if (event.locals.session) {
    const bloque = doitBloquerEcriture({
      methode: event.request.method,
      chemin: event.url.pathname,
      lectureSeule: await tenantEnLectureSeule(
        event.locals.session.user.tenantId,
      ),
    });
    if (bloque) {
      if (event.url.pathname.startsWith("/api/")) {
        return new Response(
          JSON.stringify({
            error: {
              code: "LECTURE_SEULE",
              message:
                "Ce tenant de démonstration est en lecture seule : aucune écriture n'est autorisée.",
            },
          }),
          {
            status: 403,
            headers: { "content-type": "application/json; charset=utf-8" },
          },
        );
      }
      return new Response(null, {
        status: 303,
        headers: { location: "/hote?lectureSeule=1" },
      });
    }
  }

  const resolveAvecLangue = (requestEvent: RequestEvent) =>
    resolve(requestEvent, {
      transformPageChunk: ({ html }) => {
        const langue = langueRequeteDocument(requestEvent);
        let sortie = html.replace(
          '<html lang="fr"',
          `<html lang="${langue}" dir="${dirDe(langue)}"`,
        );
        // Spec 011, T050 : sur /reserver, le CSS critique enrichi (classes du
        // parcours tunnel + .ds / mobile-* / mode-lite, extrait par
        // scripts/extraire-css-critique.mjs) part en ligne dans le HTML et le
        // stylesheet complet se charge en asynchrone (rel=preload bascule par
        // /css-differ.js externe, jamais de handler inline : la CSP
        // script-src 'self' l'interdit). Sans JavaScript, le <noscript> garde
        // la balise stylesheet d'origine. Le rejet mesure le 2026-12-15
        // (variante preload, CLS 0.34, perf 0.80) portait sur un critique
        // appauvri (utilitaires seuls) ; le critique enrichi couvre des la
        // premiere peinture tout ce que le tunnel affiche au-dessus de la
        // ligne de flottaison, donc pas de FOUC ni de decalage au bascule.
        const chemin = requestEvent.url.pathname;
        if (chemin === "/reserver" || chemin.startsWith("/reserver/")) {
          let injecte = false;
          sortie = sortie.replace(
            /<link[^>]*rel="stylesheet"[^>]*>/g,
            (balise) => {
              const href = /href="([^"]+)"/.exec(balise)?.[1] ?? "";
              if (!href) return balise;
              const preload = `<link rel="preload" as="style" href="${href}" data-css-differ>`;
              const secours = `<noscript>${balise}</noscript>`;
              if (injecte) return preload + secours;
              injecte = true;
              return (
                `<style data-critique-reserver>${CSS_CRITIQUE_RESERVER}</style>` +
                preload +
                secours +
                `<script src="/css-differ.js" defer></script>`
              );
            },
          );
          if (!injecte) {
            sortie = sortie.replace(
              "</head>",
              `<style data-critique-reserver>${CSS_CRITIQUE_RESERVER}</style></head>`,
            );
          }
        }
        return sortie;
      },
    });

  // FR-040 : le doublon est écarté avant le routage, donc avant toute écriture.
  const doublon = await reponseDoublon(event);
  if (doublon) return doublon;

  const reponse = await svelteKitHandler({
    auth,
    event,
    resolve: resolveAvecLangue,
    building,
  });
  const entetes = new Headers(reponse.headers);
  for (const [cle, valeur] of Object.entries(entetesSecurite(event.url.pathname))) {
    entetes.set(cle, valeur);
  }
  // L'identifiant de requête suit la réponse : support, journaux, traces.
  entetes.set("x-request-id", requestId);
  // FR-029 : une erreur serveur d'API part toujours en JSON, jamais en page
  // HTML ; `handleError` l'a déjà journalisée avec l'identifiant de requête.
  const normaliserErreurApi = doitNormaliserErreurApi({
    chemin: event.url.pathname,
    statut: reponse.status,
    contentType: reponse.headers.get("content-type"),
  });
  if (normaliserErreurApi) {
    for (const [cle, valeur] of Object.entries(entetesErreurApi(requestId))) {
      entetes.set(cle, valeur);
    }
    // Le corps HTML est remplacé : sa longueur et son empreinte ne valent plus.
    entetes.delete("content-length");
    entetes.delete("etag");
  } else {
    // FR-028 : cache public réservé aux pages vitrine anonymes ; toute réponse
    // personnalisée (session, cookie de langue, écriture de cookie) est
    // `private, no-store`. Une route qui a déjà posé son cache garde la main.
    const cacheControl = enteteCacheHtml({
      chemin: event.url.pathname,
      methode: event.request.method,
      statut: reponse.status,
      contentType: reponse.headers.get("content-type"),
      aSession: Boolean(event.locals.session),
      aCookieLangue: Boolean(event.cookies.get(COOKIE_LANGUE)),
      aSetCookie: reponse.headers.has("set-cookie"),
      cacheControlExistant: reponse.headers.get("cache-control"),
    });
    if (cacheControl) {
      entetes.set("Cache-Control", cacheControl);
      if (cachePublic(cacheControl))
        entetes.set("Vary", "Accept-Language, Cookie");
    }
  }
  if (cheminWidget(event.url.pathname)) {
    // Le widget doit pouvoir être embarqué sur un site externe.
    entetes.set(
      "Content-Security-Policy",
      "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; form-action 'self'; base-uri 'self'; object-src 'none'; frame-ancestors *",
    );
    entetes.delete("X-Frame-Options");
  }
  // Spec 011, T050 : compression du HTML dynamique (assets déjà pré-compressés
  // par adapter-node). Uniquement les 200 HTML hors erreur API normalisée :
  // jamais les corps JSON, redirections ni réponses sans corps.
  const contentTypeReponse = reponse.headers.get("content-type") ?? "";
  const doitCompresser =
    !normaliserErreurApi &&
    reponse.status === 200 &&
    contentTypeReponse.toLowerCase().includes("text/html") &&
    Boolean(reponse.body);
  let corpsFinal: BodyInit | null = normaliserErreurApi
    ? corpsErreurApi(requestId)
    : reponse.body;
  if (doitCompresser) {
    const { corps, encodage } = await compresserHtml(
      reponse.body,
      event.request.headers.get("accept-encoding"),
    );
    if (encodage && corps) {
      corpsFinal = new Blob([new Uint8Array(corps)]);
      entetes.set("Content-Encoding", encodage);
      entetes.delete("content-length");
      entetes.delete("etag");
      const varyActuel = entetes.get("vary") ?? "";
      const varyParts = varyActuel
        .split(",")
        .map((partie) => partie.trim())
        .filter(Boolean);
      if (!varyParts.some((partie) => partie.toLowerCase() === "accept-encoding")) {
        varyParts.push("Accept-Encoding");
      }
      entetes.set("Vary", varyParts.join(", "));
    }
  }
  return new Response(corpsFinal, {
    status: reponse.status,
    statusText: reponse.statusText,
    headers: entetes,
  });
};

export const handle: Handle = ({ event, resolve }) => {
  // Identifiant de requête (FR-021) : posé sur chaque requête serveur,
  // renvoyé en en-tête, journalisé avec chaque erreur et affiché sur la
  // page d'erreur. Un client peut le citer pour retrouver l'incident.
  const requestId =
    event.request.headers.get("x-request-id")?.slice(0, 64) ||
    genererRequestId();
  event.locals.requestId = requestId;

  // FR-021 : tout ce que la requête déclenche — pages staff, actions de
  // formulaire, crons, API — s'exécute dans ce contexte. Les lignes de
  // journal et le journal d'exécution des tâches l'y lisent sans le répéter.
  return executerAvecContexte(
    {
      requestId,
      chemin: event.url.pathname,
      methode: event.request.method,
    },
    () => traiterRequete({ event, resolve }),
  );
};

/**
 * Erreurs de page (FR-020) : toute erreur inattendue est journalisée avec
 * l'identifiant de requête (stdout, et table `journaux_applicatifs` via
 * FR-016), capturée par Sentry si configuré, et la page d'erreur reçoit un
 * message court + l'identifiant — jamais une trace.
 */
export const handleError: HandleServerError = ({ kind, error, event }) => {
  const requestId = event.locals.requestId ?? genererRequestId();
  const statut =
    kind === "framework" || kind === "validation"
      ? (error as { status: number }).status
      : kind === "app"
        ? ((error as { status?: number }).status ?? 500)
        : 500;
  const contexte = {
    requestId,
    chemin: event.url.pathname,
    methode: event.request.method,
    statut,
  };
  if (kind === "unknown" || statut >= 500) {
    logErreur("erreur.page", error, contexte);
  }
  if (kind === "app" || kind === "framework") {
    return { ...(error as Record<string, unknown>), requestId };
  }
  return {
    status: 500,
    message: "Une erreur inattendue est survenue. Elle a été enregistrée.",
    requestId,
  };
};
