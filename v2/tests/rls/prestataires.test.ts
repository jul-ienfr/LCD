/** FR-049 — annuaire des prestataires : isolation tenant et garde-fous SQL. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const lire = (chemin: string): string =>
  readFileSync(new URL(`../../${chemin}`, import.meta.url), "utf8");

const migration = lire("drizzle/0119_prestataires.sql");
const journal = JSON.parse(
  lire("drizzle/meta/_journal.json").replace(/^﻿/, ""),
) as {
  entries: { idx: number; tag: string }[];
};

const schema = lire("src/infrastructure/db/schema.ts");
const depot = lire(
  "src/infrastructure/db/repositories/prestataire-repository.ts",
);
const routeIntervenants = lire(
  "src/routes/hote/intervenants/+page.server.ts",
);
const routeDispatch = lire("src/routes/hote/dispatch/+page.server.ts");
const routeEntretien = lire("src/routes/hote/entretien/+page.server.ts");
const routePresta = lire("src/routes/presta/+page.server.ts");
const exportTenant = lire("src/routes/api/exports/tenant/+server.ts");

describe("migration de l’annuaire prestataire", () => {
  it("est référencée dans le journal après 0118", () => {
    const entree = journal.entries.find((item) => item.tag === "0119_prestataires");
    expect(entree?.idx).toBe(119);
    expect(journal.entries.some((item) => item.tag === "0118_zone_tenant")).toBe(
      true,
    );
  });

  it("ajoute le profil au compte sans dupliquer l’identité", () => {
    expect(migration).toContain('ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "telephone"');
    expect(migration).toContain('"specialites" text[]');
    expect(migration).toContain('"tarif_horaire_centimes" integer');
    expect(migration).toContain("users_specialites_check");
    expect(migration).toContain("users_tarif_horaire_check");
    expect(migration).toContain("users_telephone_check");
  });

  it("crée une table de rattachement multi-tenant avec clé composite", () => {
    expect(migration).toContain('CREATE TABLE IF NOT EXISTS "prestataire_zones"');
    expect(migration).toContain('"tenant_id" uuid NOT NULL');
    expect(migration).toContain('"prestataire_id" text NOT NULL');
    expect(migration).toContain('"zone_id" uuid NOT NULL');
    expect(migration).toContain(
      'PRIMARY KEY ("tenant_id","prestataire_id","zone_id")',
    );
    expect(migration).toContain(
      'FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id")',
    );
  });

  it("active la RLS et le trigger SECURITY DEFINER de même tenant", () => {
    expect(migration).toContain(
      'ALTER TABLE "prestataire_zones" ENABLE ROW LEVEL SECURITY',
    );
    expect(migration).toContain("prestataire_zones_isolation");
    expect(migration).toContain("verifier_prestataire_zone_meme_tenant");
    expect(migration).toMatch(/SECURITY DEFINER\s+SET search_path = public, pg_temp/);
    expect(migration).toContain('u.role = \'presta\'');
    expect(migration).toContain("z.tenant_id = NEW.tenant_id");
    expect(migration).toContain("ERRCODE = '23514'");
    expect(migration).toContain(
      'REVOKE ALL ON FUNCTION verifier_prestataire_zone_meme_tenant() FROM public',
    );
  });

  it("reflète la table dans le schéma Drizzle", () => {
    expect(schema).toContain('export const prestataireZones = pgTable(');
    expect(schema).toContain('"prestataire_zones"');
    expect(schema).toContain('primaryKey({ columns: [t.tenantId, t.prestataireId, t.zoneId] })');
    expect(schema).toContain('specialites: text("specialites").array()');
  });
});

describe("dépôt prestataire", () => {
  it("ne lit et n’écrit que dans le tenant courant", () => {
    expect(depot).toContain("withTenant(");
    expect(depot).toContain("eq(users.tenantId, tenantId)");
    expect(depot).toContain("eq(prestataireZones.tenantId, tenantId)");
    expect(depot).toContain("eq(zonesOperationnelles.tenantId, tenantId)");
  });

  it("revérifie le rôle presta et l’appartenance des zones", () => {
    expect(depot).toContain('cible.role !== "presta"');
    expect(depot).toContain("inArray(zonesOperationnelles.id, zoneIds)");
    expect(depot).toContain("valides.length !== zoneIds.length");
  });
});

describe("intégration aux écrans", () => {
  it("l’annuaire alimente les profils, le dispatch et l’entretien", () => {
    expect(routeIntervenants).toContain("EnregistrerProfilPrestataire");
    expect(routeIntervenants).toContain("profilCorrespondAuFiltre");
    expect(routeIntervenants).toContain('action: "prestataire.profil"');
    expect(routeDispatch).toContain("prestataireCompatible");
    expect(routeDispatch).toContain("new DrizzlePrestataireRepository()");
    expect(routeEntretien).toContain("new DrizzlePrestataireRepository()");
    expect(routeEntretien).toContain("prestataireId");
    expect(routePresta).toContain("new DrizzlePrestataireRepository()");
  });

  it("l’export tenant inclut le profil et les zones prestataires", () => {
    expect(exportTenant).toContain("telephone: users.telephone");
    expect(exportTenant).toContain("specialites: users.specialites");
    expect(exportTenant).toContain("tarifHoraireCentimes: users.tarifHoraireCentimes");
    expect(exportTenant).toContain("prestataireZones: listePrestataireZones");
  });
});
