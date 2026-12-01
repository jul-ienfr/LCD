import { describe, expect, it } from "vitest";
import {
  chaineRequeteCanonique,
  encoderSegment,
  horodatages,
  normaliserChemin,
  presignerUrl,
  signerRequete,
} from "@/lib/server/signature-s3";

/**
 * Vecteurs de référence produits par `botocore` (SigV4, service `s3`) avec
 * des identifiants et une horloge figés. Ils prouvent que la signature
 * maison est bit pour bit celle qu'attend un service S3 : sans cela,
 * l'adapter ne serait vérifié que contre lui-même.
 */
const IDENTIFIANTS = {
  accessKeyId: "AKIDEXAMPLE",
  secretAccessKey: "wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY",
};
const DATE = new Date("2015-08-30T12:36:00.000Z");
const EMPTY_SHA256 =
  "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";

function signature(entetes: Record<string, string>): string {
  const autorisation = entetes.authorization ?? "";
  const trouve = /Signature=([0-9a-f]{64})$/u.exec(autorisation);
  expect(trouve, autorisation).not.toBeNull();
  return trouve![1]!;
}

describe("signature SigV4 S3 — vecteurs de référence", () => {
  it("signe une lecture GET sans corps", () => {
    const signee = signerRequete(IDENTIFIANTS, "us-east-1", {
      methode: "GET",
      chemin: "/lcd/photos/a%20b.jpg",
      hote: "127.0.0.1:9000",
      maintenant: DATE,
    });
    expect(signee.entetes["x-amz-content-sha256"]).toBe(EMPTY_SHA256);
    expect(signee.entetes["x-amz-date"]).toBe("20150830T123600Z");
    expect(signee.entetes.authorization).toContain(
      "Credential=AKIDEXAMPLE/20150830/us-east-1/s3/aws4_request",
    );
    expect(signee.entetes.authorization).toContain(
      "SignedHeaders=host;x-amz-content-sha256;x-amz-date",
    );
    expect(signature(signee.entetes)).toBe(
      "c6981b6f6c9945b5bc53ee17a7c66ee18010b242987bb4ac9747ee3d31bd334d",
    );
    expect(signee.url).toBe("127.0.0.1:9000/lcd/photos/a%20b.jpg");
  });

  it("signe une écriture PUT avec corps et type de contenu", () => {
    const corps = new TextEncoder().encode("bonjour lcd");
    const signee = signerRequete(IDENTIFIANTS, "us-east-1", {
      methode: "PUT",
      chemin: "/lcd/photos/a%20b.jpg",
      hote: "127.0.0.1:9000",
      corps,
      entetes: { "Content-Type": "image/jpeg" },
      maintenant: DATE,
    });
    expect(signee.entetes["x-amz-content-sha256"]).toBe(
      "57577be4a6a41dd59a0f24f0c5f7705a98171856933758aa8c787bd6c6a395a0",
    );
    expect(signee.entetes["content-type"]).toBe("image/jpeg");
    expect(signee.entetes.authorization).toContain(
      "SignedHeaders=content-type;host;x-amz-content-sha256;x-amz-date",
    );
    expect(signature(signee.entetes)).toBe(
      "a43fe6e701a3725ba73c4fbabb11a94fafe3a301bdc2a4bbe5e673390fca45e8",
    );
  });

  it("signe une suppression DELETE", () => {
    const signee = signerRequete(IDENTIFIANTS, "us-east-1", {
      methode: "DELETE",
      chemin: "/lcd/photos/a%20b.jpg",
      hote: "127.0.0.1:9000",
      maintenant: DATE,
    });
    expect(signature(signee.entetes)).toBe(
      "18e2ac74afe16cef53e5135ab27615e0e21c74bdd2380ed6349beb4df0705a87",
    );
  });

  it("signe un endpoint en sous-domaine (seau.hote) dans une autre région", () => {
    const signee = signerRequete(IDENTIFIANTS, "fr-par", {
      methode: "GET",
      chemin: "/a%20b.jpg",
      hote: "lcd.s3.fr-par.scw.cloud",
      maintenant: DATE,
    });
    expect(signee.entetes.authorization).toContain(
      "Credential=AKIDEXAMPLE/20150830/fr-par/s3/aws4_request",
    );
    expect(signature(signee.entetes)).toBe(
      "d1b39965fb9a72e729a7caa9d7745d97a7cab7b9375e8c7bbc251e7a1b33e3dd",
    );
  });

  it("produit une URL présignée identique à celle du SDK", () => {
    const url = presignerUrl(IDENTIFIANTS, "us-east-1", {
      chemin: "/lcd/photos/a%20b.jpg",
      hote: "127.0.0.1:9000",
      expirationSecondes: 900,
      maintenant: DATE,
    });
    expect(url).toBe(
      "127.0.0.1:9000/lcd/photos/a%20b.jpg" +
        "?X-Amz-Algorithm=AWS4-HMAC-SHA256" +
        "&X-Amz-Credential=AKIDEXAMPLE%2F20150830%2Fus-east-1%2Fs3%2Faws4_request" +
        "&X-Amz-Date=20150830T123600Z" +
        "&X-Amz-Expires=900" +
        "&X-Amz-SignedHeaders=host" +
        "&X-Amz-Signature=923647ac8c80d7785905bf67db92790ba52240f516c38a9ab3a76191e2cabb9e",
    );
  });
});

describe("signature SigV4 S3 — règles de forme", () => {
  it("trie les paramètres de requête comme AWS", () => {
    expect(chaineRequeteCanonique("b=2&a=1&a=0")).toBe("a=0&a=1&b=2");
    expect(chaineRequeteCanonique("")).toBe("");
    expect(chaineRequeteCanonique("prefix=photos%2F")).toBe(
      "prefix=photos%2F",
    );
  });

  it("encode strictement les segments (RFC 3986, sans échappement laxiste)", () => {
    expect(encoderSegment("a b.jpg")).toBe("a%20b.jpg");
    expect(encoderSegment("l'été!")).toBe("l%27%C3%A9t%C3%A9%21");
  });

  it("normalise le chemin sans le ré-encoder", () => {
    expect(normaliserChemin("/lcd//photos/./a%20b.jpg")).toBe(
      "/lcd/photos/a%20b.jpg",
    );
    expect(normaliserChemin("lcd/a/../b")).toBe("/lcd/b");
  });

  it("garde des horodatages AWS stables à la seconde", () => {
    expect(horodatages(new Date("2026-12-01T10:20:30.456Z"))).toEqual({
      amzDate: "20261201T102030Z",
      jour: "20261201",
    });
  });

  it("normalise les en-têtes signés (espaces réduits, casse insensible)", () => {
    const signee = signerRequete(IDENTIFIANTS, "us-east-1", {
      methode: "PUT",
      chemin: "/lcd/k",
      hote: "127.0.0.1:9000",
      entetes: { "Cache-Control": "  no-cache   no-store " },
      maintenant: DATE,
    });
    expect(signee.entetes["cache-control"]).toBe("no-cache no-store");
  });
});
