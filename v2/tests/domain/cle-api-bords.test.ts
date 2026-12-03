import { describe, expect, it } from "vitest";
import {
  cleApiUtilisable,
  creerCleApi,
  genererCleApi,
  hacherCleApi,
  prefixeCleApi,
  revoquerCleApi,
} from "@/domain/cle-api";

/**
 * Clé API — branches de bord (couverture 100 %).
 */
describe("cle-api : bords", () => {
  it("génère une clé préfixée et son empreinte", () => {
    const generee = genererCleApi();
    expect(generee.cle.startsWith("lcd_")).toBe(true);
    expect(generee.prefixe).toBe(prefixeCleApi(generee.cle));
    expect(generee.hash).toBe(hacherCleApi(generee.cle));
  });

  it("utilise l'horloge courante pour la date de création par défaut", () => {
    const avant = Date.now();
    const { entite } = creerCleApi({
      id: "cle-1",
      tenantId: "tenant-1",
      nom: "Test",
      scopes: ["logements:lire"],
    });
    expect(Date.parse(entite.creeLe)).toBeGreaterThanOrEqual(avant - 1000);
    expect(cleApiUtilisable(entite)).toBe(true);
  });

  it("utilise l'horloge courante pour une révocation sans date fournie", () => {
    const { entite } = creerCleApi({
      id: "cle-2",
      tenantId: "tenant-1",
      nom: "Test",
      scopes: ["prix:lire"],
    });
    const revoquee = revoquerCleApi(entite);
    expect(revoquee.revoqueLe).not.toBeNull();
    expect(cleApiUtilisable(revoquee)).toBe(false);
  });
});
