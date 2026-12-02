/**
 * Contrat d'ouverture (spec 007) — les invariants vérifiables sans HTTP.
 *
 * Complète `tests/application/ouvrir-porte.test.ts` par ce qui relève du
 * contrat public : vocabulaire fermé, absence d'entity_id, signature du
 * webhook entrant.
 */

import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { MotifRefus } from "@/domain/portes/porte";

const MOTIFS: MotifRefus[] = [
  "non_autorise",
  "porte_inconnue",
  "porte_inactive",
  "box_injoignable",
  "cooldown_active",
  "garde_refusee",
  "confirmation_requise",
];

/** Même algorithme que la route `api/ha/evenements`. */
function signer(secret: string, corps: string): string {
  return `sha256=${createHmac("sha256", secret).update(corps).digest("hex")}`;
}

describe("contrat d'ouverture", () => {
  it("le vocabulaire des motifs est fermé et sans doublon", () => {
    expect(new Set(MOTIFS).size).toBe(MOTIFS.length);
    expect(MOTIFS).toHaveLength(7);
  });

  it("aucun entity_id dans le domaine ni le service (SC-004)", () => {
    const racine = join(process.cwd(), "src");
    for (const fichier of [
      "domain/portes/porte.ts",
      "domain/portes/politique-ouverture.ts",
      "application/services/ouvrir-porte.ts",
    ]) {
      const contenu = readFileSync(join(racine, fichier), "utf8");
      // `entity_id` peut apparaître en commentaire d'interdiction ; c'est une
      // occurrence dans du code qui est interdite.
      const lignesCode = contenu
        .split("\n")
        .filter((l) => !l.trim().startsWith("*") && !l.trim().startsWith("//"));
      expect(lignesCode.join("\n")).not.toMatch(/entity_id\s*[:=]/);
    }
  });

  it("la signature du webhook est symétrique et sensible au contenu", () => {
    const secret = "secret-de-test";
    const corps = JSON.stringify({ type: "porte.ouverture", porte: "hall" });
    const signature = signer(secret, corps);

    expect(signature).toMatch(/^sha256=[0-9a-f]{64}$/);
    expect(signer(secret, corps)).toBe(signature);
    expect(signer(secret, corps + " ")).not.toBe(signature);
    expect(signer("autre-secret", corps)).not.toBe(signature);
  });
});
