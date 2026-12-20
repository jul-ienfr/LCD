import { describe, expect, it } from "vitest";
import {
  OBLIGATIONS_CONFORMITE,
  dateIsoValide,
  obligationsAffichables,
  sourcePubliable,
  sourcesParCode,
  type ObligationConformite,
  type SourceConformite,
} from "@/domain/conformite-publique";

const AUJOURDHUI = "2026-12-06";

function source(partiel: Partial<SourceConformite> = {}): SourceConformite {
  return {
    organisme: "Service-Public.fr",
    libelle: "Page officielle",
    url: "https://www.service-public.gouv.fr/particuliers/vosdroits/F16096",
    majLe: "2026-01-01",
    revueLe: "2026-12-06",
    reviserAvant: "2027-12-06",
    ...partiel,
  };
}

function obligation(sourceTest?: SourceConformite | undefined): ObligationConformite {
  return {
    code: "dpe-ges",
    titre: "DPE et GES",
    resume: "Diagnostic à annexer au contrat.",
    portee: "Tout logement",
    ...(sourceTest === undefined ? {} : { source: sourceTest }),
  };
}

describe("catalogue public de conformité (FR-083)", () => {
  it("couvre les cinq obligations du tableau hôte, sans doublon", () => {
    const codes = OBLIGATIONS_CONFORMITE.map((obligation) => obligation.code);
    expect(codes).toEqual([
      "enregistrement",
      "dpe-ges",
      "copro",
      "taxe",
      "police",
    ]);
    expect(new Set(codes).size).toBe(codes.length);
    for (const item of OBLIGATIONS_CONFORMITE) {
      expect(item.titre.trim(), item.code).not.toBe("");
      expect(item.resume.trim(), item.code).not.toBe("");
      expect(item.source, item.code).toBeDefined();
    }
  });

  it("publie toutes les obligations à la date de revue", () => {
    expect(obligationsAffichables(OBLIGATIONS_CONFORMITE, AUJOURDHUI)).toHaveLength(
      OBLIGATIONS_CONFORMITE.length,
    );
  });

  it("conserve la même source des deux côtés (page et tableau)", () => {
    const sources = sourcesParCode();
    for (const item of OBLIGATIONS_CONFORMITE) {
      expect(sources.get(item.code)).toBe(item.source);
    }
  });
});

describe("règle « pas de source datée, pas d'affichage » (FR-086, T205b)", () => {
  it("masque une obligation sans source", () => {
    expect(sourcePubliable(undefined, AUJOURDHUI)).toBe(false);
    expect(obligationsAffichables([obligation()], AUJOURDHUI)).toEqual([]);
  });

  it("masque une source dont la revue est échue", () => {
    const expiree = source({ reviserAvant: "2026-12-05" });
    expect(sourcePubliable(expiree, AUJOURDHUI)).toBe(false);
    expect(obligationsAffichables([obligation(expiree)], AUJOURDHUI)).toEqual([]);
  });

  it("accepte une source dont la revue court encore jusqu'au jour même", () => {
    const limite = source({ reviserAvant: AUJOURDHUI });
    expect(sourcePubliable(limite, AUJOURDHUI)).toBe(true);
    expect(obligationsAffichables([obligation(limite)], AUJOURDHUI)).toHaveLength(1);
  });

  it("refuse une URL non HTTPS ou vide", () => {
    for (const url of [
      "http://www.service-public.gouv.fr/particuliers/vosdroits/F16096",
      "javascript:alert(1)",
      "",
    ]) {
      expect(sourcePubliable(source({ url }), AUJOURDHUI), url).toBe(false);
    }
  });

  it("refuse une source incomplète ou incohérente en dates", () => {
    expect(sourcePubliable(source({ organisme: "  " }), AUJOURDHUI)).toBe(false);
    expect(sourcePubliable(source({ libelle: "" }), AUJOURDHUI)).toBe(false);
    expect(sourcePubliable(source({ majLe: "2026-13-40" }), AUJOURDHUI)).toBe(
      false,
    );
    expect(
      sourcePubliable(
        source({ majLe: "2026-12-06", revueLe: "2026-11-01" }),
        AUJOURDHUI,
      ),
    ).toBe(false);
    expect(
      sourcePubliable(source({ revueLe: "2026-12-07" }), "2026-12-06"),
    ).toBe(false);
  });

  it("refuse une date du jour invalide", () => {
    expect(sourcePubliable(source(), "pas-une-date")).toBe(false);
    expect(sourcePubliable(source(), "2026-02-30")).toBe(false);
  });

  it("valide le format des dates calendaires", () => {
    expect(dateIsoValide("2026-12-06")).toBe(true);
    expect(dateIsoValide("2026-2-6")).toBe(false);
    expect(dateIsoValide("2026-02-29")).toBe(false);
    expect(dateIsoValide("2024-02-29")).toBe(true);
    expect(dateIsoValide(null)).toBe(false);
  });

  it("ne publie que les obligations encore sourcées", () => {
    const valide = obligation(source());
    const expiree = obligation(source({ reviserAvant: "2025-01-01" }));
    const sansSource = obligation();
    const publiees = obligationsAffichables(
      [valide, expiree, sansSource],
      AUJOURDHUI,
    );
    expect(publiees).toEqual([valide]);
  });
});
