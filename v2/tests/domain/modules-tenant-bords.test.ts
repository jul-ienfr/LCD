import { describe, expect, it } from "vitest";
import { moduleDeChemin, prefixeCouvre } from "@/domain/modules-tenant";

describe("modules par tenant — décodage des segments", () => {
  it("décode un segment encodé avant de comparer", () => {
    // `/hote/mess%61ges` décode en `/hote/messages` et relève de la messagerie.
    expect(moduleDeChemin("/hote/mess%61ges")).toBe("inbox");
    expect(prefixeCouvre("/hote/messages", "/hote/mess%61ges")).toBe(true);
  });

  it("retombe sur le segment brut quand le décodage échoue", () => {
    // `%E0%A4%A` est une séquence UTF-8 invalide : `decodeURIComponent` lève,
    // le segment est conservé tel quel et ne correspond à aucun module.
    expect(moduleDeChemin("/hote/%E0%A4%A")).toBeNull();
    expect(prefixeCouvre("/hote/%E0%A4%A", "/hote/%E0%A4%A")).toBe(true);
  });

  it("ignore la requête et le fragment avant de découper", () => {
    expect(moduleDeChemin("/hote/messages?onglet=1#haut")).toBe("inbox");
  });
});
