import { describe, expect, it } from "vitest";
import {
  CATALOGUE_FOURNISSEURS,
  type CodeFournisseur,
} from "@/domain/fournisseur";
import { ErreurMetier } from "@/domain/erreurs";
import { creerFournisseur } from "@/infrastructure/adapters/fournisseurs";

/**
 * T175 — vérité des capacités fournisseur.
 *
 * Chaque adaptateur reprend la fiche du catalogue, et une capacité déclarée
 * fausse se traduit par un refus explicite (`FOURNISSEUR_NON_SUPPORTE`) ou par
 * l'absence de méthode — jamais par un envoi simulé. Ce test ne frappe aucun
 * fournisseur : il ne teste que les capacités non supportées.
 */

const CODES = CATALOGUE_FOURNISSEURS.map((fiche) => fiche.code);

function erreurNonSupporte() {
  return expect.objectContaining({
    code: expect.stringMatching(
      /^FOURNISSEUR_(NON_SUPPORTE|LECTURE_SEULE)$/,
    ),
  });
}

describe("contrat de capacités des fournisseurs", () => {
  it("couvre tous les codes du catalogue, sans doublon", () => {
    expect(new Set(CODES).size).toBe(CODES.length);
    expect(CODES).toEqual([
      "beds24",
      "channex",
      "smoobu",
      "hostport",
      "nobeds",
    ]);
  });

  for (const fiche of CATALOGUE_FOURNISSEURS) {
    describe(fiche.code, () => {
      const fournisseur = creerFournisseur(fiche.code);

      it("reprend exactement la fiche du catalogue", () => {
        expect(fournisseur.code).toBe(fiche.code);
        expect(fournisseur.mode).toBe(fiche.mode);
        expect(fournisseur.capacites).toEqual(fiche.capacites);
      });

      it("n'expose pas de messaging quand la capacité est fausse", () => {
        if (fiche.capacites.messaging) {
          expect(typeof fournisseur.lireMessages).toBe("function");
          expect(typeof fournisseur.envoyerMessage).toBe("function");
        } else {
          expect(fournisseur.lireMessages).toBeUndefined();
          expect(fournisseur.envoyerMessage).toBeUndefined();
        }
      });

      it("refuse une écriture de disponibilités non supportée", async () => {
        if (fiche.capacites.ecritureDisponibilites) return;
        await expect(
          fournisseur.pousserDisponibilites([]),
        ).rejects.toEqual(erreurNonSupporte());
      });

      it("refuse une écriture de restrictions non supportée", async () => {
        if (fiche.capacites.ecritureRestrictions) return;
        await expect(
          fournisseur.pousserRestrictions([]),
        ).rejects.toEqual(erreurNonSupporte());
      });

      it("refuse une écriture de tarifs en lecture seule", async () => {
        if (fiche.mode !== "lecture_seule") return;
        await expect(fournisseur.pousserTarifs([])).rejects.toEqual(
          erreurNonSupporte(),
        );
      });

      it("rejette un webhook sans secret configuré", async () => {
        const entree = {
          headers: new Headers(),
          corps: "{}",
        };
        await expect(fournisseur.verifierWebhook(entree)).resolves.toBe(false);
      });
    });
  }

  it("refuse un code inconnu", () => {
    expect(() => creerFournisseur("inconnu")).toThrow(ErreurMetier);
    try {
      creerFournisseur("inconnu" as CodeFournisseur);
    } catch (erreur) {
      expect(erreur).toBeInstanceOf(ErreurMetier);
      expect((erreur as ErreurMetier).code).toBe("FOURNISSEUR_INVALIDE");
    }
  });
});
