import type { StockageFichiers } from "@/application/ports/stockage";
import { fetchAvecReessais } from "./http-retry";
import {
  encoderChemin,
  encoderSegment,
  presignerUrl,
  signerRequete,
  type IdentifiantsS3,
} from "@/lib/server/signature-s3";

/**
 * Adapter S3-compatible (Cloudflare R2, OVH, Scaleway, MinIO, S3Mock,
 * Amazon S3) — sans SDK : la signature SigV4 est calculée localement
 * (`@/lib/server/signature-s3`), ce qui évite d'ajouter une dépendance lourde
 * au runtime et garde l'adapter testable hors réseau.
 *
 * Configuration (toutes facultatives, défauts de développement dans `env`) :
 * - `S3_ENDPOINT` : racine HTTP(S) du service, ex. `https://s3.fr-par.scw.cloud` ;
 * - `S3_BUCKET` : nom du seau ;
 * - `S3_REGION` : région de signature (`auto` pour R2, `us-east-1` pour MinIO) ;
 * - `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY` ;
 * - `S3_FORCE_PATH_STYLE` : `true` (défaut) pour un endpoint générique,
 *   `false` pour un endpoint qui attend le seau en sous-domaine.
 *
 * Le seau est créé à la demande : le stockage ne dépend d'aucune étape
 * manuelle sur un environnement neuf (S3Mock, MinIO local, R2 vierge).
 */

export interface OptionsStockageS3 {
  endpoint: string;
  seau: string;
  region: string;
  identifiants: IdentifiantsS3;
  /** `true` : `/seau/cle` (défaut). `false` : `seau.hote/cle`. */
  pathStyle?: boolean;
  /** Durée de vie par défaut d'une URL présignée. */
  expirationSecondes?: number;
  /** Délai d'une requête S3. */
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  /** Horloge injectable pour les tests. */
  maintenant?: () => Date;
}

interface Cible {
  hote: string;
  chemin: string;
}

/**
 * La signature renvoie `hote + chemin + ?requete` (forme canonique AWS) :
 * l'URL complète se compose en préfixant le schéma.
 */
function urlComplete(protocole: string, urlSignee: string): string {
  return `${protocole}//${urlSignee}`;
}

/**
 * Adapter S3-compatible. Toute clé est relative au seau : elle ne peut pas
 * sortir du préfixe, comme pour le stockage local.
 */
export function creerStockageS3(options: OptionsStockageS3): StockageFichiers {
  const endpoint = new URL(options.endpoint);
  if (endpoint.protocol !== "http:" && endpoint.protocol !== "https:") {
    throw new Error("S3_ENDPOINT doit être une URL http(s).");
  }
  const pathStyle = options.pathStyle ?? true;
  const expiration = options.expirationSecondes ?? 900;
  const timeoutMs = options.timeoutMs ?? 15_000;
  const seau = options.seau;
  if (!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/u.test(seau)) {
    throw new Error("S3_BUCKET doit être un nom de seau valide (minuscules).");
  }

  const racine = endpoint.pathname.replace(/\/+$/, "");

  function cible(cle: string, avecSeau = true): Cible {
    const morceaux = cle
      .split("/")
      .filter((morceau) => morceau !== "" && morceau !== ".");
    if (morceaux.includes("..")) {
      throw new Error("Clé de stockage invalide.");
    }
    if (morceaux.length === 0) {
      throw new Error("Clé de stockage vide.");
    }
    const cheminCle = encoderChemin(morceaux.join("/"));
    const cheminSeau = encoderSegment(seau);
    if (pathStyle) {
      return {
        hote: endpoint.host,
        chemin: avecSeau
          ? `${racine}/${cheminSeau}/${cheminCle}`
          : `${racine}/${cheminSeau}`,
      };
    }
    return {
      hote: `${seau}.${endpoint.host}`,
      chemin: avecSeau ? `${racine}/${cheminCle}` : racine || "/",
    };
  }

  async function envoyer(
    methode: "GET" | "PUT" | "DELETE" | "HEAD",
    cle: string,
    corps?: Uint8Array,
    entetes?: Record<string, string>,
  ): Promise<Response> {
    const c = cible(cle);
    const signee = signerRequete(options.identifiants, options.region, {
      methode,
      chemin: c.chemin,
      hote: c.hote,
      corps,
      entetes,
      maintenant: options.maintenant?.(),
    });
    // Les types DOM exigent un `ArrayBuffer` non partagé : on copie dans une
    // vue neuve (les fichiers sont de taille photo, la copie est négligeable)
    // plutôt que de forcer un cast.
    let charge: Uint8Array<ArrayBuffer> | undefined;
    if (corps) {
      charge = new Uint8Array(corps.length);
      charge.set(corps);
    }
    return fetchAvecReessais(
      urlComplete(endpoint.protocol, signee.url),
      {
        method: methode,
        headers: signee.entetes,
        ...(charge ? { body: new Blob([charge]) } : {}),
      },
      {
        timeoutMs,
        reessais: 2,
        rejouerErreurReseau: methode === "GET",
        ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
      },
    );
  }

  function erreurS3(action: string, cle: string, reponse: Response): Error {
    // Le corps d'erreur S3 est du XML ; on n'en garde que le code HTTP pour ne
    // jamais exposer d'identifiant ni de nom de seau dans un message d'erreur.
    return new Error(
      `Stockage S3 : ${action} impossible pour « ${cle} » (HTTP ${reponse.status}).`,
    );
  }

  let seauVerifie = false;

  async function assurerSeau(): Promise<void> {
    if (seauVerifie) return;
    const c = cible("init", false);
    const signee = signerRequete(options.identifiants, options.region, {
      methode: "PUT",
      chemin: c.chemin,
      hote: c.hote,
      maintenant: options.maintenant?.(),
    });
    const reponse = await fetchAvecReessais(
      urlComplete(endpoint.protocol, signee.url),
      { method: "PUT", headers: signee.entetes },
      {
        timeoutMs,
        reessais: 1,
        ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
      },
    );
    // 200 = créé, 409 = existe déjà : les deux sont un succès.
    if (reponse.status !== 200 && reponse.status !== 409 && reponse.status !== 204) {
      throw new Error(
        `Stockage S3 : seau « ${seau} » indisponible (HTTP ${reponse.status}).`,
      );
    }
    seauVerifie = true;
  }

  return {
    async put(cle, corps, contentType) {
      // Valider la clé AVANT toute création de seau : une clé invalide ne
      // doit provoquer aucun appel réseau.
      cible(cle);
      await assurerSeau();
      const reponse = await envoyer("PUT", cle, corps, {
        "content-type": contentType || "application/octet-stream",
      });
      if (!reponse.ok) throw erreurS3("écriture", cle, reponse);
    },

    async get(cle) {
      cible(cle);
      const reponse = await envoyer("GET", cle);
      if (reponse.status === 404) {
        throw new Error(`Stockage S3 : fichier « ${cle} » introuvable.`);
      }
      if (!reponse.ok) throw erreurS3("lecture", cle, reponse);
      return new Uint8Array(await reponse.arrayBuffer());
    },

    async signedUrl(cle, expiresInSeconds) {
      const c = cible(cle);
      const url = presignerUrl(options.identifiants, options.region, {
        chemin: c.chemin,
        hote: c.hote,
        expirationSecondes: expiresInSeconds > 0 ? expiresInSeconds : expiration,
        maintenant: options.maintenant?.(),
      });
      return urlComplete(endpoint.protocol, url);
    },

    async delete(cle) {
      cible(cle);
      const reponse = await envoyer("DELETE", cle);
      // S3 renvoie 204 ; 404 signifie déjà absent : l'opération est idempotente.
      if (!reponse.ok && reponse.status !== 404) {
        throw erreurS3("suppression", cle, reponse);
      }
    },
  };
}
