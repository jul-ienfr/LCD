import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * ADR-07 — hébergement gratuit du pilote.
 *
 * L'ADR fixe un budget : la pile complète doit tenir sous le crédit mensuel de
 * 20 $ du plan Northflank Sandbox. Ces gardes empêchent qu'une modification
 * silencieuse de l'ADR fasse passer la cible gratuite au-dessus du crédit, ou
 * qu'un runbook concurrent redevienne la seule référence.
 *
 * Les prix de calcul viennent de l'API publique Northflank
 * (`https://api.northflank.com/v1/plans`, relevés le 2026-05-15).
 */
// Les tests tournent depuis `v2/` ; les documents vivent à la racine du dépôt.
const RACINE = path.resolve(__dirname, "../../..");

const lire = (relatif: string): string =>
  readFileSync(path.join(RACINE, relatif), "utf8");

const ADR = lire("docs/decisions/ADR-07-hebergement-gratuit-northflank.md");
const RUNBOOK = lire("docs/ops/runbook-northflank.md");

/** Extrait un montant « 12,00 $ » ou « 5.40 $ » et le rend en nombre. */
function montantDollars(texte: string, libelle: string): number {
  const motif = new RegExp(`${libelle}[^\\n]*?(\\d+(?:[.,]\\d+)?)\\s*\\$`, "i");
  const trouve = texte.match(motif);
  if (!trouve) throw new Error(`montant introuvable pour « ${libelle} »`);
  return Number(trouve[1]!.replace(",", "."));
}

describe("ADR-07 — budget gratuit du pilote", () => {
  it("retient le crédit mensuel de 20 $ et un plafond d'alerte", () => {
    expect(ADR).toContain("20 $");
    expect(RUNBOOK).toContain("Billing thresholds");
  });

  it("chiffre le service web sous le crédit", () => {
    // nf-compute-20 = 0,2 vCPU / 512 Mo = 5,40 $/mois (API Northflank).
    const web = montantDollars(ADR, "`nf-compute-20`");
    expect(web).toBeGreaterThan(0);
    expect(web).toBeLessThan(20);
  });

  it("garde la somme des postes sous le crédit de 20 $", () => {
    const total = montantDollars(ADR, "\\*\\*Total\\*\\*");
    expect(total).toBeLessThanOrEqual(20);
  });

  it("prévoit un repli si la base dépasse son plan", () => {
    expect(ADR).toContain("nf-compute-10");
    expect(ADR).toContain("2,70 $");
  });

  it("porte les critères de sortie vers la cible payante", () => {
    for (const seuil of [
      "premier encaissement",
      "2 logements",
      "dépassement du crédit",
    ]) {
      expect(ADR.toLowerCase()).toContain(seuil);
    }
  });
});

describe("ADR-07 — cohérence avec la cible ADR-06", () => {
  it("ne remplace pas ADR-06 mais le limite à la phase de test", () => {
    expect(ADR).toContain("Remplace / remplacé par : ADR-06 pour la phase de test uniquement");
    expect(ADR).toContain("production commerciale");
  });

  it("renvoie explicitement vers le runbook VPS pour la sortie", () => {
    expect(RUNBOOK).toContain("docs/ops/runbook-production.md");
    expect(RUNBOOK).toContain("Migration ultérieure vers ADR-06");
  });

  it("décrit le déploiement réellement exécutable", () => {
    // Job de migration séparé : le runtime n'a jamais la connexion owner.
    expect(RUNBOOK).toContain("npm run db:migrate");
    expect(RUNBOOK).toContain("MIGRATION_DATABASE_URL");
    expect(ADR).toContain("le runtime n'a jamais");
  });

  it("crée le rôle applicatif et le compte admin avant de démarrer web", () => {
    // Sans ce rôle, DATABASE_URL (lcd_app) est refusé au premier chargement.
    expect(RUNBOOK).toContain("npm run db:role-app");
    expect(RUNBOOK).toContain("npm run db:seed");
    expect(RUNBOOK).toContain("SEED_ADMIN_EMAIL");
    // Le script de rôle n'active TLS que sur sslmode=require explicite.
    expect(RUNBOOK).toContain("sslmode=require");
  });

  it("couvre les crons par GitHub Actions, la plateforme n'ayant pas de cron in-process", () => {
    for (const workflow of [
      "v2-moniteur-externe.yml",
      "v2-backup.yml",
      "v2-verif-restauration.yml",
      "v2-recette-quotidienne.yml",
    ]) {
      expect(RUNBOOK).toContain(workflow);
    }
    expect(RUNBOOK).toContain("LCD_APP_URL");
  });
});
