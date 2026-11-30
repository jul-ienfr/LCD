/**
 * FR-053 — Garde-fous statiques de la migration 0117.
 *
 * Le comportement SQL est aussi exercé par `npm run db:test-migrations`
 * sur une base jetable. Ces tests verrouillent les garanties de minimisation,
 * rétention par tenant, lots bornés et effacement des justificatifs externes.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const lire = (chemin: string): string =>
  readFileSync(new URL(`../../${chemin}`, import.meta.url), "utf8");

const migration = lire("drizzle/0117_rgpd_operations.sql");
const moduleRetention = lire("src/lib/server/retention.ts");
const scoreRepository = lire(
  "src/infrastructure/db/repositories/score-intervenant-repository.ts",
);
const routeCron = lire("src/routes/api/cron/verifier-taches/+server.ts");
const planificateur = lire("src/lib/server/planificateur-exploitation.ts");
const journal = JSON.parse(lire("drizzle/meta/_journal.json")) as {
  entries: { idx: number; tag: string; when: number }[];
};

const FONCTIONS = [
  { nom: "duree_retention_rgpd", signature: "uuid, text, integer" },
  { nom: "lister_depenses_rgpd_expirees", signature: "integer, integer" },
  { nom: "marquer_echec_purge_depense_rgpd", signature: "uuid" },
  { nom: "purger_depenses_rgpd", signature: "jsonb" },
  { nom: "purger_pointages_rgpd", signature: "integer, integer" },
  { nom: "purger_validations_rgpd", signature: "integer, integer" },
];

function blocFonction(nom: string): string {
  const debut = migration.indexOf(`CREATE OR REPLACE FUNCTION ${nom}(`);
  expect(debut).toBeGreaterThanOrEqual(0);
  const fin = migration.indexOf("$$;--> statement-breakpoint", debut);
  expect(fin).toBeGreaterThan(debut);
  return migration.slice(debut, fin);
}

describe("migration 0117 : données métier RGPD (FR-053)", () => {
  it("remplace les e-mails d'auteur par un identifiant du même tenant", () => {
    expect(migration).toContain('SET "cree_par" = u."id"');
    expect(migration).toContain('d."tenant_id" = u."tenant_id"');
    expect(migration).toContain('lower(d."cree_par") = lower(u."email")');
    expect(migration).toContain('WHERE "cree_par" LIKE \'%@%\'');
    expect(migration).toContain(
      'ADD COLUMN IF NOT EXISTS "justificatif_rgpd_dernier_echec_le" timestamp with time zone',
    );
  });

  it("conserve le statut de preuve et autorise les détails purgés", () => {
    expect(migration).toContain(
      'ADD COLUMN IF NOT EXISTS "preuve_rgpd_purgee_le" timestamp with time zone',
    );
    expect(migration).toContain('"preuve_rgpd_purgee_le" IS NOT NULL');
    expect(migration).toContain('length("preuve_motif_refus") >= 10');
    expect(blocFonction("purger_validations_rgpd")).toContain(
      "preuve_rgpd_purgee_le = now()",
    );
    expect(blocFonction("purger_validations_rgpd")).not.toMatch(
      /SET\s+preuve_statut\s*=/,
    );
  });

  it("lit la durée du registre du tenant et la borne de 1 à 120 mois", () => {
    const duree = blocFonction("duree_retention_rgpd");
    expect(duree).toContain("entrees -> p_code ->> 'dureeMois'");
    expect(duree).toContain("FROM rgpd_registres");
    expect(duree).toContain("WHERE tenant_id = p_tenant_id");
    expect(duree).toContain("greatest(1, least(120,");
    expect(duree).toContain("p_defaut_mois, 36)");

    expect(blocFonction("lister_depenses_rgpd_expirees")).toContain(
      "duree_retention_rgpd(",
    );
    expect(blocFonction("lister_depenses_rgpd_expirees")).toContain(
      "d.tenant_id, 'depenses'",
    );
    expect(blocFonction("purger_pointages_rgpd")).toContain(
      "m.tenant_id, 'pointages'",
    );
    expect(blocFonction("purger_validations_rgpd")).toContain(
      "m.tenant_id, 'validations'",
    );
  });

  it("borne les lots de dépenses et refuse un tableau SQL trop grand", () => {
    const lister = blocFonction("lister_depenses_rgpd_expirees");
    expect(lister).toContain("p_limite integer DEFAULT 200");
    expect(lister).toContain("LIMIT greatest(1, least(p_limite, 1000))");
    expect(lister).toContain(
      "d.justificatif_rgpd_dernier_echec_le NULLS FIRST",
    );
    expect(lister).toContain("d.date_depense, d.id");

    const purger = blocFonction("purger_depenses_rgpd");
    expect(purger).toContain("jsonb_typeof(p_ids) <> 'array'");
    expect(purger).toContain("jsonb_array_length(p_ids) > 1000");
    // La sélection expirée autorise la suppression : ne pas revalider une
    // durée entre la suppression du fichier et celle de la ligne.
    expect(purger).not.toContain("duree_retention_rgpd(");
    expect(purger).not.toContain("d.date_depense < (");
  });

  it("borne aussi les mises à jour de pointages et de validations", () => {
    for (const nom of ["purger_pointages_rgpd", "purger_validations_rgpd"]) {
      const bloc = blocFonction(nom);
      expect(bloc).toContain("p_limite integer DEFAULT 200");
      expect(bloc).toContain("LIMIT greatest(1, least(p_limite, 1000))");
      expect(bloc).toContain("ORDER BY m.date, m.id");
      expect(bloc).toContain("FOR UPDATE");
    }

    const pointages = blocFonction("purger_pointages_rgpd");
    for (const colonne of [
      "duree_prevue_minutes",
      "debut_reel",
      "fin_reelle",
      "debut_reel_source",
      "fin_reelle_source",
      "debut_reel_recu_le",
      "fin_reelle_recu_le",
    ]) {
      expect(pointages).toContain(`${colonne} = NULL`);
    }
  });

  it("efface l'historique de validation du même tenant et de la même mission", () => {
    const validations = blocFonction("purger_validations_rgpd");
    expect(validations).toContain("m.preuve_statut <> 'a_soumettre'");
    expect(validations).toContain("m.preuve_rgpd_purgee_le IS NULL");
    expect(validations).toContain(
      "greatest(m.preuve_soumise_le, m.preuve_validee_le, m.updated_at)",
    );
    expect(validations).toContain("WHEN m.preuve_statut = 'soumise'");
    expect(validations).toContain("DELETE FROM preuves_intervention_transitions t");
    expect(validations).toContain("t.tenant_id = m.tenant_id AND t.mission_id = m.id");
    expect(validations).toContain("preuve_validee_par = NULL");
    expect(validations).toContain("preuve_motif_refus = NULL");
  });

  it("conserve un agrégat de refus pour ne pas fausser les scores", () => {
    expect(migration).toContain(
      'ADD COLUMN IF NOT EXISTS "preuve_refus_historique" boolean NOT NULL DEFAULT false',
    );
    expect(migration).toContain('SET "preuve_refus_historique" = true');
    expect(migration).toContain('t."vers" = \'refusee\'');
    expect(scoreRepository).toContain("missions.preuveRefusHistorique");
    expect(scoreRepository).not.toContain("preuvesInterventionTransitions");
  });

  it("réserve les fonctions SECURITY DEFINER au rôle applicatif", () => {
    for (const fonction of FONCTIONS) {
      const bloc = blocFonction(fonction.nom);
      expect(bloc).toContain("SECURITY DEFINER");
      expect(bloc).toContain("SET search_path = public, pg_temp");
      expect(migration).toContain(
        `REVOKE ALL ON FUNCTION ${fonction.nom}(${fonction.signature}) FROM public`,
      );
      expect(migration).toContain(
        `GRANT EXECUTE ON FUNCTION ${fonction.nom}(${fonction.signature}) TO lcd_app`,
      );
    }
    expect(migration).toContain("IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lcd_app')");
  });

  it("est déclarée juste après 0116 dans le journal Drizzle", () => {
    const idx = journal.entries.findIndex(
      (entree) => entree.tag === "0117_rgpd_operations",
    );
    expect(idx).toBeGreaterThan(0);
    expect(journal.entries[idx]?.idx).toBe(117);
    expect(journal.entries[idx - 1]?.tag).toBe("0116_depenses_zones");
    expect(journal.entries[idx]?.when).toBeGreaterThan(
      journal.entries[idx - 1]?.when ?? 0,
    );
  });
});

describe("câblage des purges FR-053", () => {
  it("supprime le justificatif externe avant la ligne conservée en base", () => {
    expect(moduleRetention).toContain("stockageFichiers().delete(cle)");
    expect(moduleRetention).toContain("await supprimerFichier(depense.justificatifCle)");
    expect(moduleRetention.indexOf("await supprimerFichier")).toBeLessThan(
      moduleRetention.indexOf("await supprimer(ids)"),
    );
    expect(moduleRetention).toContain("depenses.justificatifs");
    expect(moduleRetention).toContain("marquer_echec_purge_depense_rgpd(");
  });

  it("appelle les trois purges et les branche sur les tâches planifiées", () => {
    for (const fonction of [
      "purger_depenses_rgpd",
      "purger_pointages_rgpd",
      "purger_validations_rgpd",
    ]) {
      expect(moduleRetention).toContain(`select ${fonction}(`);
    }
    expect(routeCron).toContain("purgerRetentions");
    expect(planificateur).toContain("purgerRetentions");
  });
});
