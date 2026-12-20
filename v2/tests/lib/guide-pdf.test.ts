import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { genererGuidePdf } from "@/lib/server/guide-pdf";
import { PolicePdfIndisponible } from "@/lib/server/polices-pdf";

const sections = [
  {
    section: "arrivee" as const,
    titre: "Arrivée",
    corps: "Sonner à l'interphone, la clé est dans la boîte.",
  },
];

describe("PDF du guide — polices Unicode", () => {
  it("génère un PDF cyrillique lisible", async () => {
    const octets = await genererGuidePdf({
      nomLogement: "Villa Océan",
      code: "VO-1",
      langue: "ru",
      sections: [
        {
          section: "arrivee",
          titre: "Прибытие",
          corps: "Позвоните в домофон, ключ в ящике.",
        },
      ],
    });
    const texte = Buffer.from(octets).toString("latin1");
    expect(texte.startsWith("%PDF")).toBe(true);
    expect(octets.length).toBeGreaterThan(1000);
  }, 30_000);

  it("génère un PDF chinois avec la police CJK", async () => {
    const octets = await genererGuidePdf({
      nomLogement: "海边别墅",
      code: "ZH-1",
      langue: "zh-CN",
      sections: [
        {
          section: "arrivee",
          titre: "入住",
          corps: "请按门铃，钥匙在信箱里。",
        },
      ],
    });
    const document = await PDFDocument.load(octets);
    expect(document.getPageCount()).toBeGreaterThan(0);
    expect(octets.length).toBeGreaterThan(1000);
  }, 60_000);

  it("refuse proprement les écritures sans façonnage complexe", async () => {
    for (const langue of ["ar", "ur", "hi", "bn"]) {
      await expect(
        genererGuidePdf({
          nomLogement: "Villa",
          code: "X",
          langue,
          sections,
        }),
      ).rejects.toBeInstanceOf(PolicePdfIndisponible);
    }
  });

  it("génère aussi un PDF latin accentué", async () => {
    const octets = await genererGuidePdf({
      nomLogement: "Villa Océan",
      code: "PL-1",
      langue: "pl",
      sections: [
        { section: "arrivee", titre: "Przyjazd", corps: "Proszę zadzwonić." },
      ],
    });
    expect(Buffer.from(octets).toString("latin1").startsWith("%PDF")).toBe(true);
  }, 30_000);
});
