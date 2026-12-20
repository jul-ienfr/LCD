import { describe, expect, it } from "vitest";
import { alternates, canoniqueDe, hrefLangue } from "@/lib/i18n/alternates";

describe("alternates (canonical + hreflang + x-default)", () => {
  it("rend le canonique sans paramètre lang ni fragment", () => {
    expect(canoniqueDe("https://lcd.test/reserver?lang=de#formulaire")).toBe(
      "https://lcd.test/reserver",
    );
    expect(canoniqueDe("https://lcd.test/aide?x=1&lang=ar&y=2")).toBe(
      "https://lcd.test/aide?x=1&y=2",
    );
    expect(canoniqueDe("https://lcd.test")).toBe("https://lcd.test/");
  });

  it("construit un alternate par langue puis x-default en dernier", () => {
    const resultat = alternates("https://lcd.test/reserver?lang=de", ["fr", "en", "ar"]);
    expect(resultat.canonical).toBe("https://lcd.test/reserver");
    expect(resultat.liens).toEqual([
      { hreflang: "fr", href: "https://lcd.test/reserver?lang=fr" },
      { hreflang: "en", href: "https://lcd.test/reserver?lang=en" },
      { hreflang: "ar", href: "https://lcd.test/reserver?lang=ar" },
      { hreflang: "x-default", href: "https://lcd.test/reserver" },
    ]);
  });

  it("dédoublonne les locales et refuse les codes vides", () => {
    const { liens } = alternates("https://lcd.test/", ["fr", "fr", " ", "zh-CN"]);
    expect(liens.map((l) => l.hreflang)).toEqual(["fr", "zh-CN", "x-default"]);
  });

  it("sans langue, seul x-default reste", () => {
    expect(alternates("https://lcd.test/legales", [])).toEqual({
      canonical: "https://lcd.test/legales",
      liens: [{ hreflang: "x-default", href: "https://lcd.test/legales" }],
    });
  });

  it("ajoute lang sans écraser les autres paramètres", () => {
    expect(hrefLangue("https://lcd.test/aide?x=1", "zh-CN")).toBe(
      "https://lcd.test/aide?x=1&lang=zh-CN",
    );
  });
});
