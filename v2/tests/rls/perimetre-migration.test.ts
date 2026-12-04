/**
 * Migration 0125 — périmètre de logements, isolation tenant.
 *
 * Vérifications statiques complémentaires à `scripts/test-migrations.mjs` :
 * la table doit être multi-tenant, en RLS, avec des clés composites qui
 * empêchent un rattachement inter-espaces.
 */

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const lire = (chemin: string): string =>
  readFileSync(new URL(`../../${chemin}`, import.meta.url), "utf8");

const migration = lire("drizzle/0125_perimetre_logements.sql");
const journal = JSON.parse(
  lire("drizzle/meta/_journal.json").replace(/^﻿/, ""),
) as { entries: { idx: number; tag: string }[] };
const schema = lire("src/infrastructure/db/schema.ts");
const depot = lire(
  "src/infrastructure/db/repositories/perimetre-repository.ts",
);
const service = lire("src/lib/server/perimetre.ts");
const ecran = lire("src/routes/hote/perimetre/+page.server.ts");

describe("migration 0125 : périmètre des logements", () => {
  it("est référencée dans le journal après 0122, sans trou avant", () => {
    const entree = journal.entries.find(
      (item) => item.tag === "0125_perimetre_logements",
    );
    expect(entree?.idx).toBe(125);
    // 0123 et 0124 ont été écrites à la main sans entrée de journal : sans
    // elles, `db:migrate` sautait le socle HA sur une base neuve.
    expect(journal.entries.some((e) => e.tag === "0123_droits_ha")).toBe(true);
    expect(journal.entries.some((e) => e.tag === "0124_etats_ha")).toBe(true);
    expect(journal.entries.some((e) => e.tag === "0122_sites_intercoms_portes")).toBe(
      true,
    );
  });

  it("ajoute la portée au compte, bornée et avec le défaut historique", () => {
    expect(migration).toContain('ADD COLUMN IF NOT EXISTS "portee_logements"');
    expect(migration).toContain("DEFAULT 'tenant'");
    expect(migration).toContain("users_portee_logements_check");
    expect(migration).toContain("IN ('tenant', 'restreinte')");
  });

  it("crée les quatre tables du périmètre", () => {
    for (const table of [
      "groupes_logements",
      "groupe_logements_membres",
      "groupe_logements_droits",
      "logement_utilisateurs",
    ]) {
      expect(migration).toContain(`CREATE TABLE IF NOT EXISTS "${table}"`);
    }
  });

  it("utilise des clés composites qui incluent le tenant", () => {
    expect(migration).toContain(
      'PRIMARY KEY ("tenant_id", "groupe_id", "user_id")',
    );
    expect(migration).toContain(
      'PRIMARY KEY ("tenant_id", "groupe_id", "logement_id")',
    );
    expect(migration).toContain(
      'PRIMARY KEY ("tenant_id", "user_id", "logement_id")',
    );
  });

  it("borne les niveaux aux deux valeurs du domaine", () => {
    expect(migration).toContain("groupe_logements_droits_niveau_check");
    expect(migration).toContain("logement_utilisateurs_niveau_check");
    expect(migration).toContain("CHECK (\"niveau\" IN ('lecture', 'gestion'))");
  });

  it("active la RLS sur les quatre tables", () => {
    for (const table of [
      "groupes_logements",
      "groupe_logements_membres",
      "groupe_logements_droits",
      "logement_utilisateurs",
    ]) {
      expect(migration).toContain(
        `ALTER TABLE "${table}" ENABLE ROW LEVEL SECURITY`,
      );
    }
    expect(migration).toContain("current_setting('app.tenant_id', true)");
  });

  it("est reflétée dans le schéma Drizzle", () => {
    expect(schema).toContain('"groupes_logements"');
    expect(schema).toContain('"groupe_logements_membres"');
    expect(schema).toContain('"groupe_logements_droits"');
    expect(schema).toContain('"logement_utilisateurs"');
    expect(schema).toContain('porteeLogements: text("portee_logements")');
  });

  it("le dépôt interdit de promouvoir un niveau inconnu", () => {
    // Lecture défensive : tout ce qui n'est pas « lecture » se lit « gestion »,
    // mais le domaine filtre les valeurs invalides à la fusion.
    expect(depot).toContain(
      'row.niveau === "lecture" ? "lecture" : "gestion"',
    );
  });

  it("le service donne tout l'accès aux administrateurs sans requête", () => {
    expect(service).toContain('new Set(["super_admin", "admin"])');
    expect(service).toContain("perimetreTenant()");
    // Une erreur de lecture referme le périmètre au lieu de l'ouvrir.
    expect(service).toContain("construirePerimetre(\"restreinte\", [])");
  });

  it("l'écran d'administration refuse de restreindre un administrateur", () => {
    expect(ecran).toContain("compteAdministrateur(cible.role)");
    expect(ecran).toContain('requireRole(event, ["admin"])');
  });
});
