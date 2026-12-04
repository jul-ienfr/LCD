/**
 * Exports déclenchés par une session staff : ils portent les droits du compte,
 * pas ceux de l'espace. Ces garde-fous statiques empêchent une régression
 * silencieuse — un export est facile à oublier parce qu'il ne s'affiche pas.
 */

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const lire = (chemin: string): string =>
  readFileSync(new URL(`../../${chemin}`, import.meta.url), "utf8");

const reservations = lire("src/routes/api/exports/reservations/+server.ts");
const facturX = lire("src/routes/api/exports/factur-x/+server.ts");
const proprio = lire("src/routes/api/exports/proprio/+server.ts");
const releve = lire("src/routes/api/proprio/releve/+server.ts");

describe("exports de session — périmètre", () => {
  it("l'export des réservations filtre logements et séjours", () => {
    expect(reservations).toContain("perimetreDeSession(session!");
    expect(reservations).toContain("filtrerParPerimetre(");
    expect(reservations).toContain("filtrerParLogement(");
  });

  it("l'archive Factur-X ne contient que les factures du périmètre", () => {
    expect(facturX).toContain("perimetreDeSession(session!, tenantId)");
    expect(facturX).toContain(
      "filtrerParLogement(\n    perimetre,\n    await new DrizzleFactureRepository()",
    );
    expect(facturX).toContain("filtrerParPerimetre(");
  });

  it("les relevés propriétaire côté staff suivent le périmètre", () => {
    for (const source of [proprio, releve]) {
      expect(source).toContain("filtrerParPerimetre(");
      expect(source).toContain("perimetreDeSession(session, tenantId)");
    }
  });

  it("l'export de portabilité reste réservé aux administrateurs", () => {
    const tenant = lire("src/routes/api/exports/tenant/+server.ts");
    expect(tenant).toContain('verifierAccesApi(session, ["admin"])');
  });
});