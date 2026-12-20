/** FR-051 — les rapports, exports et relevés directs filtrent tous par zone. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const lire = (chemin: string): string =>
  readFileSync(new URL(`../../${chemin}`, import.meta.url), "utf8");

const routeRapports = lire("src/routes/hote/rapports/+page.server.ts");
const routeCompta = lire("src/routes/hote/compta/+page.server.ts");
const routeReleve = lire("src/routes/api/proprio/releve/+server.ts");
const routeExportProprio = lire("src/routes/api/exports/proprio/+server.ts");
const factures = lire("src/infrastructure/db/repositories/facture-repository.ts");
const paiements = lire("src/infrastructure/db/repositories/paiement-repository.ts");
const reservations = lire(
  "src/infrastructure/db/repositories/reservation-repository.ts",
);
const rapports = lire(
  "src/infrastructure/db/repositories/rapports-repository.ts",
);
const logementsProprietaire = lire(
  "src/infrastructure/db/repositories/logement-proprietaire-repository.ts",
);

const exportsStaff = [
  "reservations",
  "factures",
  "paiements",
  "comptable",
  "statistiques",
  "rapport-pdf",
  "fec",
  "factur-x",
].map((nom) => ({
  nom,
  source: lire(`src/routes/api/exports/${nom}/+server.ts`),
}));

describe("filtres de zone des rapports et exports", () => {
  it("valide le paramètre zone sur les écrans de rapports et de comptabilité", () => {
    for (const route of [routeRapports, routeCompta]) {
      expect(route).toContain("resoudreFiltreZone(event.url, tenantId)");
      expect(route).toContain("suffixeZone");
    }
  });

  it("propage la zone à tous les exports staff", () => {
    for (const { nom, source } of exportsStaff) {
      expect(source, nom).toMatch(/resoudreFiltreZone\(/);
      expect(source, nom).toContain("zoneId");
    }
  });

  it("conserve la restriction propriétaire dans les relevés directs", () => {
    for (const route of [routeReleve, routeExportProprio]) {
      expect(route).toMatch(
        /listerLogements\(\s*tenantId,\s*session\.user\.id,\s*zoneId,?\s*\)/,
      );
      expect(route).toContain("assignation.userId === session.user.id");
    }
  });

  it("filtre les réservations et les mandats par le logement du tenant", () => {
    expect(reservations).toContain("eq(logements.zoneId, zoneId)");
    expect(reservations).toContain("eq(logements.tenantId, tenantId)");
    expect(rapports).toContain("eq(logements.zoneId, zoneId)");
    expect(rapports).toContain("eq(logements.tenantId, tenantId)");
    expect(logementsProprietaire).toContain("eq(logements.zoneId, zoneId)");
    expect(logementsProprietaire).toContain("eq(logements.tenantId, tenantId)");
  });

  it("rattache une facture à une zone uniquement via son logement du tenant", () => {
    expect(factures).toContain("exists(");
    expect(factures).toContain("eq(logements.id, factures.logementId)");
    expect(factures).toContain("eq(logements.tenantId, tenantId)");
    expect(factures).toContain("eq(logements.zoneId, zoneId)");
  });

  it("privilégie la facture puis la réservation pour la zone d’un paiement", () => {
    expect(paiements).toContain("exists(");
    expect(paiements).toContain("eq(logements.id, factures.logementId)");
    expect(paiements).toContain("isNull(paiements.factureId)");
    expect(paiements).toContain("eq(logements.id, reservations.logementId)");
    expect(paiements).toContain("eq(logements.tenantId, tenantId)");
    expect(paiements).toContain("eq(logements.zoneId, zoneId)");
    expect(paiements.indexOf("eq(logements.id, factures.logementId)")).toBeLessThan(
      paiements.indexOf("isNull(paiements.factureId)"),
    );
  });
});
