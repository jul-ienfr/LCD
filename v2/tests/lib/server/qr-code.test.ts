import { describe, expect, it } from "vitest";
import { lienQrValide, qrCodeDataUrl } from "@/lib/server/qr-code";

describe("QR des liens publics (T030)", () => {
  it("accepte un lien HTTP(S) absolu", () => {
    expect(lienQrValide("https://lcd.fr/guide/abc.def")).toBe(true);
    expect(lienQrValide("http://127.0.0.1:4173/guide/abc")).toBe(true);
  });

  it("refuse un contenu qui n'est pas un lien HTTP(S)", () => {
    for (const valeur of [
      "",
      "   ",
      "javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "/guide/relatif",
      "pas une url",
      `https://lcd.fr/${"a".repeat(2_100)}`,
    ]) {
      expect(lienQrValide(valeur), valeur.slice(0, 40)).toBe(false);
    }
  });

  it("génère un PNG en data URL", async () => {
    const dataUrl = await qrCodeDataUrl("https://lcd.fr/guide/abc.def");
    expect(dataUrl.startsWith("data:image/png;base64,")).toBe(true);
    expect(dataUrl.length).toBeGreaterThan(200);
  });

  it("borne la largeur et la marge demandées", async () => {
    const petit = await qrCodeDataUrl("https://lcd.fr/guide/abc", {
      largeur: 10,
      marge: 99,
    });
    const grand = await qrCodeDataUrl("https://lcd.fr/guide/abc", {
      largeur: 5_000,
    });
    expect(petit.startsWith("data:image/png;base64,")).toBe(true);
    expect(grand.startsWith("data:image/png;base64,")).toBe(true);
    expect(grand.length).toBeGreaterThan(petit.length);
  });

  it("refuse d'encoder un contenu non sûr", async () => {
    await expect(
      qrCodeDataUrl("javascript:alert(1)"),
    ).rejects.toThrow(/URL HTTP/);
  });
});