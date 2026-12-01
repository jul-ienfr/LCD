import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * `.env.example` est la seule liste de variables qu'un nouvel environnement
 * peut recopier. Toute clé acceptée par le schéma doit donc y figurer, même
 * commentée quand un défaut sûr suffit (base de staging, copie hors-site…).
 * Sans ce test, une variable ajoutée au schéma reste invisible jusqu'à la
 * première panne en production.
 */

const RACINE = process.cwd();

/** Clés du schéma zod de `src/lib/env.ts` (propriétés à deux espaces). */
function clesSchema(): string[] {
  const source = readFileSync(join(RACINE, "src", "lib", "env.ts"), "utf8");
  return [...source.matchAll(/^ {2}([A-Z0-9_]+):/gm)].map((m) => m[1]!);
}

/**
 * Clés documentées dans `.env.example`, commentées comprises : une ligne
 * `# CLE=...` documente la variable et son défaut sans l'activer.
 */
function clesExemple(): Set<string> {
  const source = readFileSync(join(RACINE, ".env.example"), "utf8");
  const cles = new Set<string>();
  for (const ligne of source.split(/\r?\n/u)) {
    const m = /^\s*#?\s*([A-Z0-9_]+)=/u.exec(ligne);
    if (m) cles.add(m[1]!);
  }
  return cles;
}

describe("documentation des variables d'environnement", () => {
  it("déclare dans .env.example chaque clé du schéma", () => {
    const schema = clesSchema();
    expect(schema.length).toBeGreaterThan(50);
    const exemple = clesExemple();
    const manquantes = schema.filter((cle) => !exemple.has(cle));
    expect(manquantes, "clés du schéma absentes de .env.example").toEqual([]);
  });

  it("ne documente aucune variable que le schéma ignore", () => {
    const schema = new Set(clesSchema());
    // Variables lues par d'autres outils que le schéma : scripts de seed,
    // provisionnement du rôle applicatif, marque blanche au build, limite
    // d'envoi de l'adaptateur Node.
    const horsSchema = new Set([
      "APP_ROLE_NAME",
      "APP_ROLE_PASSWORD",
      "BODY_SIZE_LIMIT",
      "MARQUE",
      "MARQUE_COURTE",
      "MARQUE_SLUG",
      "NETLIFY_DB_URL",
    ]);
    const fantomes = [...clesExemple()].filter(
      (cle) => !schema.has(cle) && !horsSchema.has(cle) && !cle.startsWith("SEED_"),
    );
    expect(fantomes, "variables documentées mais inconnues du schéma").toEqual(
      [],
    );
  });
});
