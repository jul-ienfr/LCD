import { describe, expect, it } from "vitest";
import { choisirLangue } from "@/domain/page-publique";

describe("page publique — repli de langue", () => {
  it("replie sur le français quand aucune langue n'est disponible", () => {
    expect(choisirLangue("en", [])).toBe("fr");
    expect(choisirLangue("de", [])).toBe("fr");
  });

  it("garde la langue demandée si elle est valide et disponible", () => {
    expect(choisirLangue("es", ["es", "it"])).toBe("es");
  });

  it("écarte une langue demandée invalide", () => {
    expect(choisirLangue("pt", ["fr", "en"])).toBe("fr");
    expect(choisirLangue("pt", ["en", "it"])).toBe("en");
  });
});
