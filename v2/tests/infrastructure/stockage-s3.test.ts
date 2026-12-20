import { describe, expect, it, vi } from "vitest";
import {
  creerStockageS3,
  type ClientS3,
} from "@/infrastructure/adapters/stockage-s3";

/**
 * Adapter S3-compatible via le SDK officiel (`@aws-sdk/client-s3`).
 *
 * Deux niveaux, comme les contrats fournisseurs :
 * 1. **contrat de forme**, toujours exécuté, client SDK simulé : commandes,
 *    clés validées AVANT réseau, création de seau, erreurs, idempotence,
 *    présignature déléguée ;
 * 2. **partie live**, opt-in (`S3_TESTS=1`) contre un S3Mock/MinIO local : elle
 *    prouve le format réel sur le réseau, jamais en production.
 */

const IDENTIFIANTS = {
  accessKeyId: "AKIDEXAMPLE",
  secretAccessKey: "wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY",
};

type CommandeRecue = { nom: string; entree: Record<string, unknown> };

function erreurSdk(nom: string, statut?: number): Error {
  const erreur = new Error(nom) as Error & {
    name: string;
    $metadata?: { httpStatusCode: number };
  };
  erreur.name = nom;
  if (statut !== undefined) erreur.$metadata = { httpStatusCode: statut };
  return erreur;
}

/** Client SDK factice : projette les commandes sur leur nom + entrée. */
function clientFactice(
  comportement: (commande: unknown) => Promise<unknown>,
): { client: ClientS3; recus: CommandeRecue[] } {
  const recus: CommandeRecue[] = [];
  const client: ClientS3 = {
    send: vi.fn(async (commande: unknown) => {
      const entree = (
        commande as { input?: Record<string, unknown> }
      ).input ?? {};
      const nom = (commande as { constructor?: { name?: string } }).constructor
        ?.name ?? "Inconnu";
      recus.push({ nom, entree });
      return comportement(commande);
    }),
  };
  return { client, recus };
}

function adapter(client: ClientS3) {
  return creerStockageS3({
    endpoint: "http://127.0.0.1:9000",
    seau: "lcd",
    region: "us-east-1",
    identifiants: IDENTIFIANTS,
    client,
    presigner: async () => "https://signee.example.test/lcd/photos/a.jpg?X-Amz-Signature=abc",
  });
}

describe("adapter S3 — contrat de forme", () => {
  it("crée le seau à la première écriture puis PutObject avec le corps et le type", async () => {
    const { client, recus } = clientFactice(async (commande) => {
      const nom = (commande as { constructor?: { name?: string } }).constructor
        ?.name;
      if (nom === "HeadBucketCommand") {
        throw erreurSdk("NotFound", 404);
      }
      return {};
    });

    await adapter(client).put(
      "photos/a.jpg",
      new TextEncoder().encode("jpeg"),
      "image/jpeg",
    );

    expect(recus.map((r) => r.nom)).toEqual([
      "HeadBucketCommand",
      "CreateBucketCommand",
      "PutObjectCommand",
    ]);
    const put = recus[2]!;
    expect(put.entree.Bucket).toBe("lcd");
    expect(put.entree.Key).toBe("photos/a.jpg");
    expect(put.entree.ContentType).toBe("image/jpeg");
    expect(new TextDecoder().decode(put.entree.Body as Uint8Array)).toBe(
      "jpeg",
    );
  });

  it("ne recrée pas le seau quand il existe (Head OK) et ne le revérifie pas ensuite", async () => {
    const { client, recus } = clientFactice(async () => ({}));

    const stockage = adapter(client);
    await stockage.put("a.jpg", new Uint8Array([1]), "image/jpeg");
    await stockage.put("b.jpg", new Uint8Array([2]), "image/jpeg");

    expect(recus.filter((r) => r.nom === "HeadBucketCommand")).toHaveLength(1);
    expect(recus.filter((r) => r.nom === "CreateBucketCommand")).toHaveLength(0);
    expect(recus.filter((r) => r.nom === "PutObjectCommand")).toHaveLength(2);
  });

  it("accepte BucketAlreadyOwnedByYou à la création", async () => {
    const { client } = clientFactice(async (commande) => {
      const nom = (commande as { constructor?: { name?: string } }).constructor
        ?.name;
      if (nom === "HeadBucketCommand") throw erreurSdk("NotFound", 404);
      if (nom === "CreateBucketCommand") {
        throw erreurSdk("BucketAlreadyOwnedByYou", 409);
      }
      return {};
    });

    await expect(
      adapter(client).put("a.jpg", new Uint8Array([1]), "image/jpeg"),
    ).resolves.toBeUndefined();
  });

  it("lit un fichier et rend les octets tels quels", async () => {
    const { client } = clientFactice(async () => ({
      Body: new Uint8Array([0xff, 0xd8, 0xff]),
    }));

    const octets = await adapter(client).get("photos/a.jpg");

    expect(Array.from(octets)).toEqual([0xff, 0xd8, 0xff]);
  });

  it("draine un corps en flux asynchrone (réponse SDK réelle)", async () => {
    async function* flux() {
      yield new Uint8Array([104, 105]);
      yield new Uint8Array([33]);
    }
    const { client } = clientFactice(async () => ({ Body: flux() }));

    const octets = await adapter(client).get("photos/a.jpg");

    expect(Array.from(octets)).toEqual([104, 105, 33]);
  });

  it("rend un NoSuchKey comme fichier introuvable, sans fuite d'identifiant", async () => {
    const { client } = clientFactice(async () => {
      throw erreurSdk("NoSuchKey", 404);
    });

    await expect(adapter(client).get("photos/absent.jpg")).rejects.toThrow(
      /introuvable/u,
    );
    await expect(adapter(client).get("photos/absent.jpg")).rejects.not.toThrow(
      /AKIDEXAMPLE/u,
    );
  });

  it("échoue proprement sur une erreur d'écriture (une seule tentative)", async () => {
    const { client, recus } = clientFactice(async (commande) => {
      const nom = (commande as { constructor?: { name?: string } }).constructor
        ?.name;
      if (nom === "PutObjectCommand") throw erreurSdk("AccessDenied", 403);
      return {};
    });

    await expect(
      adapter(client).put("a.jpg", new Uint8Array([1]), "image/jpeg"),
    ).rejects.toThrow(/écriture impossible/u);
    expect(
      recus.filter((r) => r.nom === "PutObjectCommand"),
    ).toHaveLength(1);
  });

  it("supprime de façon idempotente (404 accepté)", async () => {
    const { client } = clientFactice(async (commande) => {
      const nom = (commande as { constructor?: { name?: string } }).constructor
        ?.name;
      if (nom === "DeleteObjectCommand") {
        throw erreurSdk("NotFound", 404);
      }
      return {};
    });

    await expect(adapter(client).delete("a.jpg")).resolves.toBeUndefined();
  });

  it("délègue la présignature au présigneur injecté avec l'expiration demandée", async () => {
    const { client } = clientFactice(async () => ({}));
    const presigner = vi.fn(async () => "https://signee.example.test/x");
    const stockage = creerStockageS3({
      endpoint: "http://127.0.0.1:9000",
      seau: "lcd",
      region: "us-east-1",
      identifiants: IDENTIFIANTS,
      client,
      presigner: presigner as never,
    });

    const url = await stockage.signedUrl("photos/a b.jpg", 60);

    expect(url).toBe("https://signee.example.test/x");
    expect(presigner).toHaveBeenCalledTimes(1);
    const [cible, commande, options] = presigner.mock.calls[0]! as unknown as [
      unknown,
      { input: Record<string, unknown> },
      { expiresIn: number },
    ];
    expect(cible).toBe(client);
    expect(commande.input.Key).toBe("photos/a b.jpg");
    expect(options.expiresIn).toBe(60);
  });

  it("refuse une clé qui sortirait du préfixe avant tout appel réseau, ou un seau invalide", async () => {
    const { client, recus } = clientFactice(async () => ({}));
    const stockage = adapter(client);

    await expect(
      stockage.put("../evasion.jpg", new Uint8Array([1]), "image/jpeg"),
    ).rejects.toThrow(/invalide/u);
    await expect(
      stockage.put("", new Uint8Array([1]), "image/jpeg"),
    ).rejects.toThrow(/vide/u);
    expect(recus).toHaveLength(0);

    expect(() =>
      creerStockageS3({
        endpoint: "http://127.0.0.1:9000",
        seau: "LCD_Majuscule",
        region: "us-east-1",
        identifiants: IDENTIFIANTS,
        client,
      }),
    ).toThrow(/S3_BUCKET/u);
  });
});

/**
 * Partie live : S3Mock/MinIO local (`docker compose -f compose.dev.yml up -d`),
 * activée par `S3_TESTS=1`. Elle vérifie le format réel sur le réseau via le
 * SDK officiel — le mock S3 ne valide pas la signature, ici on prouve le
 * câblage complet (put/get/signedUrl/delete).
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
