import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  artefactsSauvegarde,
  etatCopieHorsSite,
  photosCouvertes,
  runDeCopie,
} from "../../scripts/verifier-sauvegarde-externe.mjs";

/**
 * Copie hors-site des sauvegardes (spec 006, FR-006/FR-007).
 *
 * La copie doit exister hors du VPS, être automatique, couvrir les photos et
 * alerter quand elle manque ou vieillit. Ce test vérifie la règle d'âge
 * (RPO 24 h + marge), la couverture photos et le branchement des workflows.
 */

const lire = (...morceaux: string[]): string =>
  readFileSync(join(process.cwd(), ...morceaux), "utf8");

const BACKUP = lire("..", ".github", "workflows", "v2-backup.yml");
const VERIF = lire("..", ".github", "workflows", "v2-verif-sauvegarde.yml");
const DOC = lire("BACKUPS.md");

const maintenant = new Date("2026-11-24T12:00:00.000Z");
const artefact = (nom: string, creeLe: string) => ({
  name: nom,
  created_at: creeLe,
  expires_at: "2026-12-24T12:00:00.000Z",
});
/** Copie complète : base + photos du même run. */
const copieComplete = (run: string, creeLe: string) => [
  artefact(`lcd-backup-${run}`, creeLe),
  artefact(`lcd-photos-${run}`, creeLe),
];

describe("copie hors-site (FR-006)", () => {
  it("ne retient que les artefacts de sauvegarde", () => {
    const liste = artefactsSauvegarde([
      artefact("lcd-backup-123", "2026-11-24T02:00:00.000Z"),
      artefact("lcd-photos-123", "2026-11-24T02:00:00.000Z"),
      { name: "preuve-sauvegarde-hors-site-1" },
      { name: null },
      {},
    ]);
    expect(liste).toHaveLength(1);
    expect(liste[0]?.name).toBe("lcd-backup-123");
  });

  it("accepte une copie complète de moins de 26 heures", () => {
    const veille = etatCopieHorsSite(
      copieComplete("1", "2026-11-23T02:00:00.000Z"),
      maintenant,
    );
    // 34 h > 26 h : la copie de la veille n'est plus conforme.
    expect(veille.conforme).toBe(false);
    const fraiche = etatCopieHorsSite(
      copieComplete("2", "2026-11-24T02:00:00.000Z"),
      maintenant,
    );
    expect(fraiche.conforme).toBe(true);
    expect(fraiche.ageHeures).toBe(10);
    expect(fraiche.photos).toBe(true);
  });

  it("échoue quand aucune copie n'existe", () => {
    const etat = etatCopieHorsSite([], maintenant);
    expect(etat).toMatchObject({
      present: false,
      conforme: false,
      nom: null,
      photos: false,
    });
  });

  it("garde la plus récente quand plusieurs copies existent", () => {
    const etat = etatCopieHorsSite(
      [
        ...copieComplete("ancienne", "2026-11-20T02:00:00.000Z"),
        ...copieComplete("recente", "2026-11-24T03:00:00.000Z"),
      ],
      maintenant,
    );
    expect(etat.nom).toBe("lcd-backup-recente");
    expect(etat.conforme).toBe(true);
  });
});

describe("photos couvertes par la copie hors-site (FR-007)", () => {
  it("exige l'archive photos du même run", () => {
    expect(
      photosCouvertes(copieComplete("42", "2026-11-24T02:00:00.000Z"), "lcd-backup-42"),
    ).toBe(true);
    // Photos d'un autre run : la sauvegarde de ce run n'est pas complète.
    expect(
      photosCouvertes(
        [
          artefact("lcd-backup-42", "2026-11-24T02:00:00.000Z"),
          artefact("lcd-photos-41", "2026-11-23T02:00:00.000Z"),
        ],
        "lcd-backup-42",
      ),
    ).toBe(false);
  });

  it("extrait le numéro de run du nom d'artefact", () => {
    expect(runDeCopie("lcd-backup-123456")).toBe("123456");
    expect(runDeCopie("lcd-photos-123456")).toBeNull();
    expect(runDeCopie(null)).toBeNull();
  });

  it("refuse une copie récente mais sans photos", () => {
    const etat = etatCopieHorsSite(
      [artefact("lcd-backup-7", "2026-11-24T02:00:00.000Z")],
      maintenant,
    );
    expect(etat.present).toBe(true);
    expect(etat.photos).toBe(false);
    expect(etat.conforme).toBe(false);
  });
});

describe("branchement de la copie hors-site (FR-006/FR-007)", () => {
  it("publie la sauvegarde comme artefact hors du serveur", () => {
    // Le numéro majeur suit les mises à jour automatiques du groupe « actions »
    // (Dependabot). Tester « v4 » en dur faisait échouer la CI dès la première
    // montée de version, sans qu'aucun comportement change : on vérifie
    // l'action et le fait qu'elle soit épinglée à une version.
    expect(BACKUP).toMatch(/actions\/upload-artifact@v\d+/);
    expect(BACKUP).toContain("lcd-backup-${{ github.run_id }}");
    expect(BACKUP).toContain("if: failure()");
    expect(BACKUP).toContain("secrets.ALERTE_WEBHOOK_URL");
  });

  it("archive et publie les photos avec leur preuve de complétude", () => {
    expect(BACKUP).toContain("db:archiver-photos");
    expect(BACKUP).toContain("lcd-photos-${{ github.run_id }}");
    expect(BACKUP).toContain("v2/backups/photos-*.tar.gz.json");
    expect(BACKUP).toContain("if-no-files-found: error");
  });

  it("vérifie chaque jour la fraîcheur de la copie", () => {
    expect(VERIF).toContain('cron: "0 4 * * *"');
    expect(VERIF).toContain("db:verifier-hors-site");
    expect(VERIF).toContain("AGE_MAX_HEURES");
    expect(VERIF).toContain("if: failure()");
  });

  it("documente la copie hors-site et sa vérification", () => {
    expect(DOC).toContain("hors-site");
    expect(DOC).toContain("v2-verif-sauvegarde");
  });
});
