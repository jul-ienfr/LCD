/** FR-051 — isolation stricte entre le tenant du logement et celui de sa zone. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const lire = (chemin: string): string =>
  readFileSync(new URL(`../../${chemin}`, import.meta.url), "utf8");

const migration = lire("drizzle/0118_zone_tenant.sql");
const repository = lire(
  "src/infrastructure/db/repositories/logement-repository.ts",
);
const route = lire("src/routes/hote/zones/+page.server.ts");
const journal = JSON.parse(lire("drizzle/meta/_journal.json")) as {
  entries: { idx: number; tag: string; when: number }[];
};

describe("migration 0118 : zones du même tenant (FR-051)", () => {
  it("neutralise les affectations inter-tenant existantes avant de verrouiller", () => {
    expect(migration).toContain('SET "zone_id" = NULL');
    expect(migration).toContain('FROM "zones_operationnelles" z');
    expect(migration).toContain('z."tenant_id" = l."tenant_id"');
    expect(migration.indexOf('SET "zone_id" = NULL')).toBeLessThan(
      migration.indexOf("CREATE OR REPLACE FUNCTION"),
    );
  });

  it("refuse une zone absente ou appartenant à un autre tenant", () => {
    expect(migration).toContain(
      "CREATE OR REPLACE FUNCTION verifier_zone_logement_meme_tenant()",
    );
    expect(migration).toContain("SECURITY DEFINER");
    expect(migration).toContain("SET search_path = public, pg_temp");
    expect(migration).toContain("z.tenant_id = NEW.tenant_id");
    expect(migration).toContain("USING ERRCODE = '23514'");
    expect(migration).toContain(
      'CREATE CONSTRAINT TRIGGER "logements_zone_meme_tenant"',
    );
    expect(migration).toContain(
      'AFTER INSERT OR UPDATE OF "zone_id" ON "logements"',
    );
    expect(migration).toContain('WHEN (NEW."zone_id" IS NOT NULL)');
    expect(migration).toContain(
      "REVOKE ALL ON FUNCTION verifier_zone_logement_meme_tenant() FROM public",
    );
  });

  it("conserve le détachement par suppression de zone et l'ordre du journal", () => {
    expect(migration).not.toContain("DROP CONSTRAINT");
    const idx = journal.entries.findIndex(
      (entree) => entree.tag === "0118_zone_tenant",
    );
    expect(journal.entries[idx]?.idx).toBe(118);
    expect(journal.entries[idx - 1]?.tag).toBe("0117_rgpd_operations");
    expect(journal.entries[idx]?.when).toBeGreaterThan(
      journal.entries[idx - 1]?.when ?? 0,
    );
  });
});

describe("frontière applicative d'affectation des zones", () => {
  it("vérifie la zone dans le tenant avant toute mise à jour", () => {
    const methode = repository.slice(repository.indexOf("async assignerZone"));
    expect(methode).toContain(".from(zonesOperationnelles)");
    expect(methode).toContain(
      "eq(zonesOperationnelles.tenantId, tenantId)",
    );
    expect(methode).toContain("eq(zonesOperationnelles.id, zoneId)");
    expect(methode).toContain("eq(logements.tenantId, tenantId)");
    expect(methode).toContain("eq(logements.id, logementId)");
    expect(methode.indexOf("if (!zone)")).toBeLessThan(
      methode.indexOf(".update(logements)"),
    );
  });

  it("expose une erreur métier sans masquer les redirections", () => {
    expect(route).toContain("if (isRedirect(erreur)) throw erreur");
    expect(route).toContain("if (erreur instanceof ErreurMetier)");
    expect(route).toContain("statut: 400, erreur: erreur.message");
  });
});
