import { describe, expect, it } from "vitest";
import {
  avisPublies,
  inviterAvis,
  masquerAvis,
  refAvisVoyageur,
  repartitionNotes,
  repondreAvis,
  type AvisVoyageur,
} from "@/domain/avis-voyageur";
import { ErreurMetier } from "@/domain/erreurs";

/**
 * Avis voyageur — import direct (couverture 100 %, FR-030).
 */

function avis(over: Partial<AvisVoyageur> = {}): AvisVoyageur {
  return {
    id: "a1",
    ref: "AVIS-12345678",
    reservationId: "res-1",
    logementId: "log-1",
    note: 4,
    commentaire: null,
    statut: "publie",
    inviteLe: "2026-01-01T00:00:00.000Z",
    recuLe: "2026-01-02T00:00:00.000Z",
    publieLe: "2026-01-03T00:00:00.000Z",
    reponseHote: null,
    ...over,
  };
}

describe("refAvisVoyageur", () => {
  it("dérive une référence stable en majuscules", () => {
    expect(refAvisVoyageur("abc12345-6789")).toBe("AVIS-ABC12345");
  });

  it("refuse une réservation vide", () => {
    expect(() => refAvisVoyageur("   ")).toThrow(ErreurMetier);
    expect(() => refAvisVoyageur(undefined as unknown as string)).toThrow(
      ErreurMetier,
    );
  });
});

describe("avisPublies — tri", () => {
  it("trie par date de publication puis de réception, à égalité zéro", () => {
    const recent = avis({
      id: "a",
      publieLe: "2026-03-01T00:00:00.000Z",
      recuLe: "2026-02-01T00:00:00.000Z",
    });
    const ancien = avis({
      id: "b",
      publieLe: "2026-01-01T00:00:00.000Z",
      recuLe: "2026-01-01T00:00:00.000Z",
    });
    const memeDate = avis({
      id: "c",
      publieLe: "2026-03-01T00:00:00.000Z",
      recuLe: "2026-02-15T00:00:00.000Z",
    });
    const sansDate = avis({ id: "d", publieLe: null, recuLe: null });
    const sansDateBis = avis({ id: "e", publieLe: null, recuLe: null });
    const recu = avisPublies([ancien, recent, memeDate, sansDate, sansDateBis]);
    expect(recu.map((a) => a.id)).toEqual(["c", "a", "b", "d", "e"]);
  });
});

describe("inviterAvis", () => {
  it("horodate l'invitation quand aucune date n'est fournie", () => {
    const invitation = inviterAvis({
      id: "a1",
      ref: "AVIS-1",
      reservationId: "res-1",
      logementId: "log-1",
      depart: "2026-06-10",
    });
    expect(invitation.statut).toBe("invite");
    expect(invitation.inviteLe).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });
});

describe("masquerAvis", () => {
  it("refuse un avis non publié", () => {
    expect(() =>
      masquerAvis(avis({ statut: "recu" }), { motif: "Motif suffisant" }),
    ).toThrow(ErreurMetier);
  });

  it("refuse un motif absent", () => {
    expect(() =>
      masquerAvis(avis(), { motif: undefined as unknown as string }),
    ).toThrow(ErreurMetier);
  });
});

describe("repondreAvis", () => {
  it("refuse une réponse absente", () => {
    expect(() =>
      repondreAvis(avis(), undefined as unknown as string),
    ).toThrow(ErreurMetier);
  });
});

describe("repartitionNotes", () => {
  it("ignore les avis non publiés ou sans note valide", () => {
    const repartition = repartitionNotes([
      avis({ id: "1", note: 5 }),
      avis({ id: "2", statut: "recu", note: 5 }),
      avis({ id: "3", note: null }),
      avis({ id: "4", note: 9 }),
      avis({ id: "5", note: 0 }),
      avis({ id: "6", note: 1 }),
    ]);
    expect(repartition).toEqual({ 1: 1, 2: 0, 3: 0, 4: 0, 5: 1 });
  });
});