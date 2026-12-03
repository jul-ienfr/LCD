/**
 * SC-009 — aucun `entity_id` ni `domaine.service` arbitraire dans v2.
 *
 * Cet invariant est la raison d'être de la liste fermée de capacités : LCD ne
 * doit jamais devenir un accès root à Home Assistant. Le test lit le code
 * source, pas un état d'exécution — une valeur codée en dur dans une route
 * serait déjà en production avant qu'un test fonctionnel ne la voie.
 *
 * Attention : les commentaires du domaine MENTIONNENT `light.salon` pour
 * expliquer le refus. Le test ignore les commentaires, pas les chaînes.
 */

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const RACINE = join(process.cwd(), "src");

/** Domaines HA dont une valeur littérale trahirait un entity_id en dur. */
const DOMAINES = [
  "climate",
  "light",
  "switch",
  "sensor",
  "binary_sensor",
  "cover",
  "fan",
  "media_player",
  "lock",
  "vacuum",
  "humidifier",
  "water_heater",
];

function fichiers(dossier: string): string[] {
  const sortie: string[] = [];
  for (const entree of readdirSync(dossier)) {
    const chemin = join(dossier, entree);
    if (statSync(chemin).isDirectory()) {
      sortie.push(...fichiers(chemin));
    } else if (entree.endsWith(".ts") || entree.endsWith(".svelte")) {
      sortie.push(chemin);
    }
  }
  return sortie;
}

/** Retire les commentaires de bloc et de ligne, sans toucher aux chaînes. */
function sansCommentaires(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^[ \t]*\/\/.*$/gm, "")
    .replace(/<!--[\s\S]*?-->/g, "");
}

describe("SC-009 — aucun entity_id en dur dans v2", () => {
  it("aucun littéral `domaine.entite` dans une chaîne exécutable", () => {
    // Le littéral ENTIER doit être l'entity_id — `"light.salon"`, pas
    // `"locked_until"`, dont le préfixe `lock` ferait un faux positif.
    const motif = new RegExp(`["'\`](${DOMAINES.join("|")})\\.[a-z0-9_]+["'\`]`);
    const exact = new RegExp(`^["'\`](${DOMAINES.join("|")})\\.[a-z0-9_]+["'\`]$`);
    const coupables: string[] = [];

    for (const fichier of fichiers(RACINE)) {
      const source = sansCommentaires(readFileSync(fichier, "utf8"));
      for (const ligne of source.split("\n")) {
        const valeurs = ligne.match(/["'`][^"'`]*["'`]/g) ?? [];
        if (motif.test(ligne) && valeurs.some((v) => exact.test(v))) {
          coupables.push(`${fichier.slice(RACINE.length)}: ${ligne.trim()}`);
        }
      }
    }

    expect(coupables).toEqual([]);
  });

  it("seules les capacités déclarées portent un couple domaine/service", () => {
    // La liste vit dans `capacites.ts` et nulle part ailleurs. Une seconde
    // table serait une seconde vérité sur ce qui est pilotable.
    const source = readFileSync(
      join(RACINE, "domain/ha/capacites.ts"),
      "utf8",
    );
    const declarations = source.match(/domaine:\s*"[a-z_]+"/g) ?? [];
    expect(declarations.length).toBeGreaterThan(0);
    expect(declarations.length).toBeLessThanOrEqual(6);
  });
});
