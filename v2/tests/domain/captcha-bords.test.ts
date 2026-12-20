import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifierChallengeCaptcha } from "@/domain/captcha";

const SECRET = "secret-de-test-suffisamment-long-32";

describe("verifierChallengeCaptcha — bords", () => {
  it("refuse un jeton sans signature ou avec un point supplémentaire", () => {
    expect(
      verifierChallengeCaptcha({
        secret: SECRET,
        token: "charge",
        nonce: "n",
        reponse: "1",
      }),
    ).toBe(false);
    expect(
      verifierChallengeCaptcha({
        secret: SECRET,
        token: "a.b.c",
        nonce: "n",
        reponse: "1",
      }),
    ).toBe(false);
  });

  it("refuse une charge illisible pour une signature valide", () => {
    // On signe nous-mêmes une charge qui n'est pas du JSON.
    const charge = Buffer.from("pas du json", "utf8").toString("base64url");
    const signature = createHmac("sha256", SECRET)
      .update(charge)
      .digest("base64url");
    expect(
      verifierChallengeCaptcha({
        secret: SECRET,
        token: `${charge}.${signature}`,
        nonce: "n",
        reponse: "1",
      }),
    ).toBe(false);
  });

  it("refuse une charge valide au mauvais schéma de champs", () => {
    const charge = Buffer.from(JSON.stringify({ q: "1 + 1" }), "utf8").toString(
      "base64url",
    );
    const signature = createHmac("sha256", SECRET)
      .update(charge)
      .digest("base64url");
    expect(
      verifierChallengeCaptcha({
        secret: SECRET,
        token: `${charge}.${signature}`,
        nonce: "n",
        reponse: "1",
      }),
    ).toBe(false);
  });

  it("refuse chaque champ obligatoire manquant séparément", () => {
    const signer = (payload: unknown) => {
      const charge = Buffer.from(JSON.stringify(payload), "utf8").toString(
        "base64url",
      );
      const signature = createHmac("sha256", SECRET)
        .update(charge)
        .digest("base64url");
      return `${charge}.${signature}`;
    };
    const e = Date.now() + 60_000;
    for (const payload of [
      { e, n: "n" }, // h manquant
      { e, h: "h" }, // n manquant
      { e: "pas-un-nombre", n: "n", h: "h" },
    ]) {
      expect(
        verifierChallengeCaptcha({
          secret: SECRET,
          token: signer(payload),
          nonce: "n",
          reponse: "1",
        }),
        JSON.stringify(payload),
      ).toBe(false);
    }
  });
});
