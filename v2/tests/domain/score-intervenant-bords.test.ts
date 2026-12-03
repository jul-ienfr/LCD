import { describe, expect, it } from "vitest";
import {
  analyserPlage,
  comparerScores,
  formaterEcartMoyen,
  type ScoreIntervenant,
} from "@/domain/score-intervenant";

/**
 * Score intervenant — branches de bord (couverture 100 %).
 */
function score(partiel: Partial<ScoreIntervenant> = {}): ScoreIntervenant {
  return {
    userId: "u-1",
    interventions: 0,
    annulees: 0,
    terminees: 0,
    pointagesMesurables: 0,
    pointagesALHeure: 0,
    retardMoyenMinutes: null,
    dureesMesurables: 0,
    dureesConformes: 0,
    ecartMoyenMinutes: null,
    preuvesValideesSansRefus: 0,
    preuvesRefuseesAuMoinsUneFois: 0,
    preuvesEnAttente: 0,
    score: null,
    qualite: null,
    ponctualite: null,
    regularite: null,
    ...partiel,
  };
}

describe("score-intervenant : bords", () => {
  it("classe un score non nul avant un score nul", () => {
    const avecScore = score({ userId: "a", score: 90 });
    const sansScore = score({ userId: "b", score: null });
    expect(comparerScores(avecScore, sansScore)).toBeLessThan(0);
    expect(comparerScores(sansScore, avecScore)).toBeGreaterThan(0);
  });

  it("départage par qualité quand les scores sont égaux mais une qualité manque", () => {
    const avecQualite = score({ userId: "a", score: 80, qualite: 90 });
    const sansQualite = score({ userId: "b", score: 80, qualite: null });
    expect(comparerScores(avecQualite, sansQualite)).toBeLessThan(0);
    expect(comparerScores(sansQualite, avecQualite)).toBeGreaterThan(0);
  });

  it("complète une borne manquante par le défaut et signale une saisie invalide", () => {
    const defauts = { du: "2026-01-01", au: "2026-01-31" };
    // `du` fourni mais invalide : on signale l'erreur et on garde les défauts.
    expect(analyserPlage("pas-une-date", null, defauts)).toEqual({
      plage: defauts,
      erreur: true,
    });
    // `au` seul fourni et valide : la borne `du` vient du défaut.
    expect(analyserPlage(null, "2026-02-15", defauts)).toEqual({
      plage: { du: "2026-01-01", au: "2026-02-15" },
      erreur: false,
    });
  });

  it("formate une durée négative avec heures et minutes", () => {
    expect(formaterEcartMoyen(-95)).toBe("-1 h 35");
    expect(formaterEcartMoyen(-0.2)).toBe("aucun écart");
  });
});
