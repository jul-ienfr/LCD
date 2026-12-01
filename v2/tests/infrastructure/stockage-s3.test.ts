import { afterEach, describe, expect, it, vi } from "vitest";
import { creerStockageS3 } from "@/infrastructure/adapters/stockage-s3";

/**
 * Adapter S3-compatible.
 *
 * Deux niveaux, comme les contrats fournisseurs :
 * 1. **contrat de forme**, toujours exécuté, `fetch` simulé : forme de l'URL,
 *    en-têtes signés, corps, statuts, idempotence, erreurs ;
 * 2. **partie live**, opt-in (`S3_TESTS=1`) contre un S3Mock/MinIO local : elle
 *    prouve le format sur le réseau, jamais en production.
 */

const IDENTIFIANTS = {
  accessKeyId: "AKIDEXAMPLE",
  secretAccessKey: "wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY",
};
const DATE = new Date("2015-08-30T12:36:00.000Z");

function adapter(fetchImpl: typeof fetch) {
  return creerStockageS3({
    endpoint: "http://127.0.0.1:9000",
    seau: "lcd",
    region: "us-east-1",
    identifiants: IDENTIFIANTS,
    fetchImpl,
    maintenant: () => DATE,
  });
}

/** `fetch` simulé qui répond selon la méthode et le chemin. */
function fetchSimule(
  reponses: Record<string, Response | (() => Response)>,
): ReturnType<typeof vi.fn> {
  return vi.fn(async (url: string | URL, init?: RequestInit) => {
    const cle = `${init?.method ?? "GET"} ${String(url)}`;
    const reponse = reponses[cle];
    if (!reponse) {
      throw new Error(`Appel inattendu : ${cle}`);
    }
    return typeof reponse === "function" ? reponse() : reponse.clone();
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("adapter S3 — contrat de forme", () => {
  it("crée le seau à la première écriture puis PUT le fichier signé", async () => {
    const fetchMock = fetchSimule({
      "PUT http://127.0.0.1:9000/lcd": new Response("", { status: 200 }),
      "PUT http://127.0.0.1:9000/lcd/photos/a.jpg": new Response("", {
        status: 200,
      }),
    });

    await adapter(fetchMock as unknown as typeof fetch).put(
      "photos/a.jpg",
      new TextEncoder().encode("jpeg"),
      "image/jpeg",
    );

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [urlCreation, initCreation] = fetchMock.mock.calls[0]! as [
      string,
      RequestInit,
    ];
    expect(urlCreation).toBe("http://127.0.0.1:9000/lcd");
    expect(initCreation.method).toBe("PUT");
    const entetesCreation = initCreation.headers as Record<string, string>;
    expect(entetesCreation.authorization).toMatch(
      /^AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE\/20150830\/us-east-1\/s3\/aws4_request, SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=[0-9a-f]{64}$/u,
    );

    const [urlFichier, initFichier] = fetchMock.mock.calls[1]! as [
      string,
      RequestInit,
    ];
    expect(urlFichier).toBe("http://127.0.0.1:9000/lcd/photos/a.jpg");
    const entetes = initFichier.headers as Record<string, string>;
    expect(entetes["content-type"]).toBe("image/jpeg");
    // Le corps est haché dans la signature : même octets, même empreinte.
    expect(entetes["x-amz-content-sha256"]).toBe(
      "41e5787e9f28562d07b891b1816b492309d646c0f2829743fa4963a9f9cc1d61",
    );
    // Le corps est un `Blob` (types DOM) : même octets que ceux hachés.
    expect(initFichier.body).toBeInstanceOf(Blob);
    expect(await (initFichier.body as Blob).text()).toBe("jpeg");
  });

  it("ne recrée pas le seau quand il existe déjà (409) et ne le refait pas ensuite", async () => {
    const fetchMock = fetchSimule({
      "PUT http://127.0.0.1:9000/lcd": new Response("", { status: 409 }),
      "PUT http://127.0.0.1:9000/lcd/a.jpg": new Response("", { status: 200 }),
      "PUT http://127.0.0.1:9000/lcd/b.jpg": new Response("", { status: 200 }),
    });
    const stockage = adapter(fetchMock as unknown as typeof fetch);

    await stockage.put("a.jpg", new Uint8Array([1]), "image/jpeg");
    await stockage.put("b.jpg", new Uint8Array([2]), "image/jpeg");

    const creations = fetchMock.mock.calls.filter(
      ([url, init]) =>
        String(url) === "http://127.0.0.1:9000/lcd" &&
        (init as RequestInit).method === "PUT",
    );
    expect(creations).toHaveLength(1);
  });

  it("lit un fichier et rend les octets tels quels", async () => {
    const fetchMock = fetchSimule({
      "GET http://127.0.0.1:9000/lcd/photos/a.jpg": new Response(
        new Uint8Array([0xff, 0xd8, 0xff]),
        { status: 200 },
      ),
    });

    const octets = await adapter(
      fetchMock as unknown as typeof fetch,
    ).get("photos/a.jpg");

    expect(Array.from(octets)).toEqual([0xff, 0xd8, 0xff]);
  });

  it("rend un 404 de lecture comme fichier introuvable, sans fuite d'URL", async () => {
    const fetchMock = fetchSimule({
      "GET http://127.0.0.1:9000/lcd/photos/absent.jpg": new Response("", {
        status: 404,
      }),
    });

    await expect(
      adapter(fetchMock as unknown as typeof fetch).get("photos/absent.jpg"),
    ).rejects.toThrow(/introuvable/u);
    await expect(
      adapter(fetchMock as unknown as typeof fetch).get("photos/absent.jpg"),
    ).rejects.not.toThrow(/AKIDEXAMPLE/u);
  });

  it("échoue proprement sur une erreur d'écriture (503 après épuisement)", async () => {
    const fetchMock = fetchSimule({
      "PUT http://127.0.0.1:9000/lcd": new Response("", { status: 200 }),
      "PUT http://127.0.0.1:9000/lcd/a.jpg": new Response("", { status: 403 }),
    });

    await expect(
      adapter(fetchMock as unknown as typeof fetch).put(
        "a.jpg",
        new Uint8Array([1]),
        "image/jpeg",
      ),
    ).rejects.toThrow(/écriture impossible/u);
    // Un 403 n'est jamais rejoué : une seule tentative.
    expect(
      fetchMock.mock.calls.filter(([url]) =>
        String(url).endsWith("/lcd/a.jpg"),
      ),
    ).toHaveLength(1);
  });

  it("supprime de façon idempotente (204 et 404 acceptés)", async () => {
    const fetchMock = fetchSimule({
      "DELETE http://127.0.0.1:9000/lcd/a.jpg": new Response(null, {
        status: 204,
      }),
      "DELETE http://127.0.0.1:9000/lcd/b.jpg": new Response("", {
        status: 404,
      }),
    });
    const stockage = adapter(fetchMock as unknown as typeof fetch);

    await expect(stockage.delete("a.jpg")).resolves.toBeUndefined();
    await expect(stockage.delete("b.jpg")).resolves.toBeUndefined();
  });

  it("signe une URL de lecture présignée avec expiration bornée", async () => {
    const stockage = adapter(vi.fn() as unknown as typeof fetch);
    const url = await stockage.signedUrl("photos/a b.jpg", 60);

    expect(url).toMatch(
      /^http:\/\/127\.0\.0\.1:9000\/lcd\/photos\/a%20b\.jpg\?X-Amz-Algorithm=AWS4-HMAC-SHA256&/u,
    );
    expect(url).toContain("X-Amz-Expires=60");
    expect(url).toMatch(/X-Amz-Signature=[0-9a-f]{64}$/u);
    // Aucun en-tête d'autorisation n'est nécessaire : la signature est dans
    // l'URL, la clé secrète n'y apparaît jamais.
    expect(url).not.toContain(IDENTIFIANTS.secretAccessKey);
  });

  it("refuse une clé qui sortirait du préfixe ou un seau invalide", async () => {
    const stockage = adapter(vi.fn() as unknown as typeof fetch);
    await expect(
      stockage.put("../evasion.jpg", new Uint8Array([1]), "image/jpeg"),
    ).rejects.toThrow(/invalide/u);
    await expect(
      stockage.put("", new Uint8Array([1]), "image/jpeg"),
    ).rejects.toThrow(/vide/u);

    expect(() =>
      creerStockageS3({
        endpoint: "http://127.0.0.1:9000",
        seau: "LCD_Majuscule",
        region: "us-east-1",
        identifiants: IDENTIFIANTS,
      }),
    ).toThrow(/S3_BUCKET/u);
  });

  it("compose l'URL en sous-domaine quand pathStyle est désactivé", async () => {
    const fetchMock = fetchSimule({
      "PUT https://lcd.s3.fr-par.scw.cloud/": new Response("", {
        status: 200,
      }),
      "PUT https://lcd.s3.fr-par.scw.cloud/photos/a.jpg": new Response("", {
        status: 200,
      }),
    });
    const stockage = creerStockageS3({
      endpoint: "https://s3.fr-par.scw.cloud",
      seau: "lcd",
      region: "fr-par",
      identifiants: IDENTIFIANTS,
      pathStyle: false,
      fetchImpl: fetchMock as unknown as typeof fetch,
      maintenant: () => DATE,
    });

    await stockage.put("photos/a.jpg", new Uint8Array([1]), "image/jpeg");

    expect(fetchMock.mock.calls.map(([url]) => String(url))).toEqual([
      "https://lcd.s3.fr-par.scw.cloud/",
      "https://lcd.s3.fr-par.scw.cloud/photos/a.jpg",
    ]);
    const entetes = (fetchMock.mock.calls[1]![1] as RequestInit)
      .headers as Record<string, string>;
    expect(entetes.authorization).toContain(
      "Credential=AKIDEXAMPLE/20150830/fr-par/s3/aws4_request",
    );
  });
});

/**
 * Partie live : S3Mock/MinIO local (`docker compose -f compose.dev.yml up -d`),
 * activée par `S3_TESTS=1`. Elle vérifie le format réel sur le réseau — le
 * mock S3 ne valide pas la signature, donc la preuve cryptographique reste
 * celle des vecteurs `botocore` ; ici on prouve le câblage.
 */
const LIVE =
  process.env.S3_TESTS === "1" || process.env.S3_TESTS === "true";

describe.skipIf(!LIVE)("adapter S3 — live local (S3_TESTS=1)", () => {
  it("écrit, relit et supprime un fichier sur le service S3 local", async () => {
    const stockage = creerStockageS3({
      endpoint: process.env.S3_ENDPOINT ?? "http://127.0.0.1:9000",
      seau: process.env.S3_BUCKET ?? "lcd",
      region: process.env.S3_REGION ?? "us-east-1",
      identifiants: {
        accessKeyId: process.env.S3_ACCESS_KEY_ID ?? "minio",
        secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "minio12345",
      },
    });
    const cle = `tests/${Date.now()}-${crypto.randomUUID()}.txt`;
    const contenu = new TextEncoder().encode("preuve stockage s3");

    await stockage.put(cle, contenu, "text/plain");
    const relu = await stockage.get(cle);
    expect(new TextDecoder().decode(relu)).toBe("preuve stockage s3");

    const url = await stockage.signedUrl(cle, 60);
    const reponse = await fetch(url);
    expect(reponse.status).toBe(200);
    expect(await reponse.text()).toBe("preuve stockage s3");

    await stockage.delete(cle);
    await expect(stockage.get(cle)).rejects.toThrow(/introuvable/u);
    // Suppression rejouée : toujours idempotente.
    await expect(stockage.delete(cle)).resolves.toBeUndefined();
  });
});
