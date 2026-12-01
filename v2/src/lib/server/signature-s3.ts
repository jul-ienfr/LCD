/**
 * Signature AWS Signature Version 4 pour un stockage S3-compatible
 * (Cloudflare R2, OVH, Scaleway, MinIO, S3Mock, Amazon S3).
 *
 * Le projet n'embarque aucun SDK S3 : la signature est calculée ici, purement,
 * avec `node:crypto`. Ce module ne fait aucun appel réseau et ne lit pas
 * `process.env` : il reçoit tout en paramètre, donc il est testable contre des
 * vecteurs de référence figés.
 *
 * Conventions retenues :
 * - charges utiles hachées (`x-amz-content-sha256` = SHA-256 du corps, ou
 *   `UNSIGNED-PAYLOAD` pour une URL présignée) ;
 * - en-têtes signés : `host` toujours, puis les en-têtes fournis triés ;
 * - chemins déjà encodés par l'appelant (clés opaques générées par
 *   l'application) : on normalise seulement les segments vides et `..`.
 */

import { createHash, createHmac } from "node:crypto";

export interface IdentifiantsS3 {
  accessKeyId: string;
  secretAccessKey: string;
}

export interface SignatureRequete {
  methode: string;
  /** Chemin absolu déjà encodé, ex. `/lcd/photos/a%20b.jpg`. */
  chemin: string;
  /** Chaîne de requête déjà encodée, sans `?`. */
  requete?: string;
  /** Hôte et port éventuel, ex. `127.0.0.1:9000`. */
  hote: string;
  /** En-têtes additionnels à signer (nom → valeur, casse libre). */
  entetes?: Record<string, string>;
  /** Corps de la requête (haché pour `x-amz-content-sha256`). */
  corps?: Uint8Array;
  /** Date de signature ; injectable pour les tests. */
  maintenant?: Date;
}

export interface RequeteSignee {
  url: string;
  entetes: Record<string, string>;
}

const ALGORITHME = "AWS4-HMAC-SHA256";

const sha256 = (donnees: Uint8Array | string): string =>
  createHash("sha256").update(donnees).digest("hex");

const hmac = (cle: Uint8Array | string, donnees: string): Buffer =>
  createHmac("sha256", cle).update(donnees, "utf8").digest();

/** Horodatages AWS : `20150830T123600Z` et `20150830`. */
export function horodatages(date: Date): {
  amzDate: string;
  jour: string;
} {
  const amzDate = date
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
  return { amzDate, jour: amzDate.slice(0, 8) };
}

/**
 * Encodage RFC 3986 des composants de chemin et de requête : les `/` du
 * chemin restent littéraux, tout le reste est encodé strictement (pas de
 * `encodeURIComponent` qui laisse passer `!'()*`).
 */
export function encoderSegment(valeur: string): string {
  return encodeURIComponent(valeur).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

export function encoderChemin(chemin: string): string {
  return chemin
    .split("/")
    .map((segment) => encoderSegment(segment))
    .join("/");
}

/** Tri canonique des paramètres de requête (nom puis valeur, encodés). */
export function chaineRequeteCanonique(requete: string): string {
  if (!requete) return "";
  const paires: [string, string][] = [];
  for (const morceau of requete.split("&")) {
    if (morceau === "") continue;
    const index = morceau.indexOf("=");
    const nom = index === -1 ? morceau : morceau.slice(0, index);
    const valeur = index === -1 ? "" : morceau.slice(index + 1);
    paires.push([nom, valeur]);
  }
  paires.sort((a, b) =>
    a[0] === b[0] ? (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0) : a[0] < b[0] ? -1 : 1,
  );
  return paires.map(([nom, valeur]) => `${nom}=${valeur}`).join("&");
}

/**
 * Signature d'une requête S3 (en-têtes `Authorization`).
 * Renvoie l'URL finale et tous les en-têtes à envoyer, `Authorization` inclus.
 */
export function signerRequete(
  identifiants: IdentifiantsS3,
  region: string,
  requete: SignatureRequete,
): RequeteSignee {
  const date = requete.maintenant ?? new Date();
  const { amzDate, jour } = horodatages(date);
  const corps = requete.corps ?? new Uint8Array(0);
  const empreinteCorps = sha256(corps);

  const entetes: Record<string, string> = {
    host: requete.hote,
    "x-amz-content-sha256": empreinteCorps,
    "x-amz-date": amzDate,
  };
  for (const [nom, valeur] of Object.entries(requete.entetes ?? {})) {
    const cle = nom.toLowerCase();
    if (cle === "host" || cle === "authorization") continue;
    entetes[cle] = valeur.trim().replace(/\s+/g, " ");
  }

  const nomsSignes = Object.keys(entetes).sort();
  const chaineEntetes = nomsSignes
    .map((nom) => `${nom}:${entetes[nom]}\n`)
    .join("");
  const entetesSignes = nomsSignes.join(";");
  const cheminCanonique = normaliserChemin(requete.chemin);
  const requeteCanonique = chaineRequeteCanonique(requete.requete ?? "");

  const requeteAnerer = [
    requete.methode.toUpperCase(),
    cheminCanonique,
    requeteCanonique,
    chaineEntetes,
    entetesSignes,
    empreinteCorps,
  ].join("\n");

  const portee = `${jour}/${region}/s3/aws4_request`;
  const aSigner = [
    ALGORITHME,
    amzDate,
    portee,
    sha256(requeteAnerer),
  ].join("\n");

  const cleSignee = hmac(
    hmac(
      hmac(hmac(`AWS4${identifiants.secretAccessKey}`, jour), region),
      "s3",
    ),
    "aws4_request",
  );
  const signature = createHmac("sha256", cleSignee)
    .update(aSigner, "utf8")
    .digest("hex");

  const url = `${requete.hote}${cheminCanonique}${
    requeteCanonique ? `?${requeteCanonique}` : ""
  }`;
  return {
    url,
    entetes: {
      ...entetes,
      authorization: `${ALGORITHME} Credential=${identifiants.accessKeyId}/${portee}, SignedHeaders=${entetesSignes}, Signature=${signature}`,
    },
  };
}

/**
 * URL présignée en lecture (signature en paramètres de requête), utile pour
 * servir un fichier sans le proxifier ni exposer la clé.
 */
export function presignerUrl(
  identifiants: IdentifiantsS3,
  region: string,
  options: {
    methode?: string;
    chemin: string;
    hote: string;
    expirationSecondes: number;
    maintenant?: Date;
  },
): string {
  const date = options.maintenant ?? new Date();
  const { amzDate, jour } = horodatages(date);
  const expiration = Math.max(1, Math.min(604_800, Math.trunc(options.expirationSecondes)));
  const portee = `${jour}/${region}/s3/aws4_request`;
  const cheminCanonique = normaliserChemin(options.chemin);
  const parametres: [string, string][] = [
    ["X-Amz-Algorithm", ALGORITHME],
    ["X-Amz-Credential", `${identifiants.accessKeyId}/${portee}`],
    ["X-Amz-Date", amzDate],
    ["X-Amz-Expires", String(expiration)],
    ["X-Amz-SignedHeaders", "host"],
  ];
  parametres.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  const requeteCanonique = parametres
    .map(([nom, valeur]) => `${encoderSegment(nom)}=${encoderSegment(valeur)}`)
    .join("&");
  const chaineEntetes = `host:${options.hote}\n`;
  const requeteAnerer = [
    (options.methode ?? "GET").toUpperCase(),
    cheminCanonique,
    requeteCanonique,
    chaineEntetes,
    "host",
    "UNSIGNED-PAYLOAD",
  ].join("\n");
  const aSigner = [ALGORITHME, amzDate, portee, sha256(requeteAnerer)].join("\n");
  const cleSignee = hmac(
    hmac(
      hmac(hmac(`AWS4${identifiants.secretAccessKey}`, jour), region),
      "s3",
    ),
    "aws4_request",
  );
  const signature = createHmac("sha256", cleSignee)
    .update(aSigner, "utf8")
    .digest("hex");
  return `${options.hote}${cheminCanonique}?${requeteCanonique}&X-Amz-Signature=${signature}`;
}

/**
 * Chemin canonique : chaque segment est encodé, les segments vides répétés et
 * les `..` sont résolus. Un chemin sans `/` initial est préfixé.
 */
export function normaliserChemin(chemin: string): string {
  const segments: string[] = [];
  for (const segment of chemin.split("/")) {
    if (segment === "" || segment === ".") continue;
    if (segment === "..") {
      segments.pop();
      continue;
    }
    segments.push(segment);
  }
  return `/${segments.join("/")}`;
}
