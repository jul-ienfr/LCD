import { describe, expect, it } from "vitest";
import {
  OBLIGATIONS_CONFORMITE,
  sourcesParCode,
  type ObligationConformite,
} from "@/domain/conformite-publique";

describe("sources de conformité sans preuve", () => {
  it("n'indexe aucune obligation dépourvue de source", () => {
    const sansSource: ObligationConformite = {
      code: "dpe-ges",
      titre: "DPE",
      resume: "Diagnostic requis.",
      portee: "Tout logement",
    };
    const sources = sourcesParCode([sansSource, OBLIGATIONS_CONFORMITE[0]!]);
    expect(sources.size).toBe(1);
    expect(sources.has("dpe-ges")).toBe(false);
  });
});
