import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { StockageFichiers } from "@/application/ports/stockage";

/**
 * Adapter S3-compatible (Cloudflare R2, OVH, Scaleway, MinIO, S3Mock, Amazon
 * S3) via le SDK officiel `@aws-sdk/client-s3` (spec 011, T023). La signature
 * SigV4 maison (`signature-s3.ts`) est retirée : le SDK signe, présigne et
 * gère les styles path/virtual-hosted.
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

export interface IdentifiantsS3 {
  accessKeyId: string;
  secretAccessKey: string;
}

/** Sous-ensemble du client SDK utilisé ici : injectable pour les tests. */
export interface ClientS3 {
  send(commande: unknown, options?: { abortSignal?: AbortSignal }): Promise<unknown>;
}

/** Présigne une commande GET : injectable pour les tests. */
export type PresignerS3 = (
  client: ClientS3,
  commande: GetObjectCommand,
  options: { expiresIn: number },
) => Promise<string>;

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
  /** Client SDK injecté (tests) ; sinon `S3Client` construit depuis les options. */
  client?: ClientS3;
  /** Présigneur injecté (tests) ; sinon `getSignedUrl` du SDK. */
  presigner?: PresignerS3;
}

interface ErreurS3 {
  name?: string;
  $metadata?: { httpStatusCode?: number };
}

function httpStatut(erreur: unknown): number | undefined {
  const statut = (erreur as ErreurS3 | null)?.$metadata?.httpStatusCode;
  return typeof statut === "number" ? statut : undefined;
}

function estDejaCree(erreur: unknown): boolean {
  const nom = (erreur as ErreurS3 | null)?.name ?? "";
  return nom === "BucketAlreadyOwnedByYou" || nom === "BucketAlreadyExists";
}

async function lireOctets(corps: unknown): Promise<Uint8Array> {
  if (corps instanceof Uint8Array) return corps;
  if (corps instanceof ArrayBuffer) return new Uint8Array(corps);
  if (
    corps !== null &&
    typeof corps === "object" &&
    Symbol.asyncIterator in corps
  ) {
    const morceaux: Uint8Array[] = [];
    let total = 0;
    for await (const morceau of corps as AsyncIterable<Uint8Array>) {
      morceaux.push(morceau);
      total += morceau.length;
    }
    const tous = new Uint8Array(total);
    let decalage = 0;
    for (const morceau of morceaux) {
      tous.set(morceau, decalage);
      decalage += morceau.length;
    }
    return tous;
  }
  throw new Error("Stockage S3 : corps de réponse inattendu.");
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
  const expiration = options.expirationSecondes ?? 900;
  const timeoutMs = options.timeoutMs ?? 15_000;
  const seau = options.seau;
  if (!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/u.test(seau)) {
    throw new Error("S3_BUCKET doit être un nom de seau valide (minuscules).");
  }

  const client: ClientS3 =
    options.client ??
    (new S3Client({
      endpoint: options.endpoint,
      region: options.region,
      forcePathStyle: options.pathStyle ?? true,
      credentials: {
        accessKeyId: options.identifiants.accessKeyId,
        secretAccessKey: options.identifiants.secretAccessKey,
      },
      requestHandler: {
        requestTimeout: timeoutMs,
        connectionTimeout: timeoutMs,
      },
    }) as unknown as ClientS3);
  const presigner: PresignerS3 =
    options.presigner ??
    ((c, commande, opts) =>
      getSignedUrl(c as unknown as S3Client, commande, opts));

  function cleValidee(cle: string): string {
    const morceaux = cle
      .split("/")
      .filter((morceau) => morceau !== "" && morceau !== ".");
    if (morceaux.includes("..")) {
      throw new Error("Clé de stockage invalide.");
    }
    if (morceaux.length === 0) {
      throw new Error("Clé de stockage vide.");
    }
    return morceaux.join("/");
  }

  function erreurS3(action: string, cle: string, erreur: unknown): Error {
    // On garde le code HTTP quand il existe, sans jamais exposer
    // d'identifiant ni de nom de seau dans un message d'erreur.
    const statut = httpStatut(erreur);
    return new Error(
      `Stockage S3 : ${action} impossible pour « ${cle} »${statut ? ` (HTTP ${statut})` : ""}.`,
    );
  }

  async function avecDelai<T>(action: () => Promise<T>): Promise<T> {
    const controleur = new AbortController();
    const timer = setTimeout(() => controleur.abort(), timeoutMs);
    try {
      return await action();
    } finally {
      clearTimeout(timer);
    }
  }

  // Une seule tentative de création de seau par processus d'adapter ; les
  // écritures concurrentes attendent la même promesse.
  let seauVerifie: Promise<void> | null = null;

  async function assurerSeau(): Promise<void> {
    seauVerifie ??= (async () => {
      try {
        await client.send(new HeadBucketCommand({ Bucket: seau }));
        return;
      } catch (erreur) {
        const statut = httpStatut(erreur);
        if (statut !== undefined && statut >= 200 && statut < 400) return;
      }
      try {
        await client.send(new CreateBucketCommand({ Bucket: seau }));
      } catch (erreur) {
        if (!estDejaCree(erreur)) throw erreur;
      }
    })();
    try {
      await seauVerifie;
    } catch (erreur) {
      seauVerifie = null;
      throw new Error(
        `Stockage S3 : seau « ${seau} » indisponible${httpStatut(erreur) ? ` (HTTP ${httpStatut(erreur)})` : ""}.`,
      );
    }
  }

  return {
    async put(cle, corps, contentType) {
      // Valider la clé AVANT toute création de seau : une clé invalide ne
      // doit provoquer aucun appel réseau.
      const clePropre = cleValidee(cle);
      await assurerSeau();
      try {
        await avecDelai(() =>
          client.send(
            new PutObjectCommand({
              Bucket: seau,
              Key: clePropre,
              Body: corps,
              ContentType: contentType || "application/octet-stream",
            }),
          ),
        );
      } catch (erreur) {
        throw erreurS3("écriture", cle, erreur);
      }
    },

    async get(cle) {
      const clePropre = cleValidee(cle);
      try {
        const reponse = (await avecDelai(() =>
          client.send(new GetObjectCommand({ Bucket: seau, Key: clePropre })),
        )) as { Body?: unknown };
        return await lireOctets(reponse.Body);
      } catch (erreur) {
        if ((erreur as ErreurS3 | null)?.name === "NoSuchKey" || httpStatut(erreur) === 404) {
          throw new Error(`Stockage S3 : fichier « ${cle} » introuvable.`);
        }
        throw erreurS3("lecture", cle, erreur);
      }
    },

    async signedUrl(cle, expiresInSeconds) {
      const clePropre = cleValidee(cle);
      return presigner(client, new GetObjectCommand({ Bucket: seau, Key: clePropre }), {
        expiresIn: expiresInSeconds > 0 ? expiresInSeconds : expiration,
      });
    },

    async delete(cle) {
      const clePropre = cleValidee(cle);
      try {
        await avecDelai(() =>
          client.send(new DeleteObjectCommand({ Bucket: seau, Key: clePropre })),
        );
      } catch (erreur) {
        // S3 renvoie 204 silencieusement ; un 404 signifie déjà absent :
        // l'opération est idempotente.
        if (httpStatut(erreur) === 404) return;
        throw erreurS3("suppression", cle, erreur);
      }
    },
  };
}
