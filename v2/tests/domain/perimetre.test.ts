/**
 * Périmètre de logements — décisions pures (vue par compte et par groupe).
 *
 * Ce que ces tests prouvent, et qui doit rester vrai :
 *
 *  - un compte sans rien de configuré (`tenant`) ne perd aucun accès ;
 *  - une attribution de groupe ne peut pas retirer un droit direct ;
 *  - une donnée de niveau inconnu est ignorée, jamais promue ;
 *  - l'administrateur n'est jamais restreint, même si la base dit le contraire ;
 *  - les listes (logements, réservations) se filtrent sans élargir.
 */

import { describe, expect, it } from "vitest";
import {
  construirePerimetre,
  exigerGestionLogement,
  exigerLectureLogement,
  exigerPorteeTenant,
  filtrerParLogement,
  filtrerParPerimetre,
  logementsVisibles,
  niveauAccesValide,
  niveauEffectif,
  peutGererLogement,
  peutVoirLogement,
  porteeLogementsValide,
  perimetreRestreint,
  perimetreTenant,
  resumerPerimetre,
  type AttributionLogement,
} from "@/domain/perimetre";
import { ErreurMetier } from "@/domain/erreurs";
import { resoudrePortee } from "@/lib/server/perimetre";

const direct = (
  logementId: string,
  niveau: AttributionLogement["niveau"],
): AttributionLogement => ({
  logementId,
  niveau,
  source: "utilisateur",
  groupeId: null,
  groupeNom: null,
});

const deGroupe = (
  logementId: string,
  niveau: AttributionLogement["niveau"],
  groupeNom = "Équipe A",
): AttributionLogement => ({
  logementId,
  niveau,
  source: "groupe",
  groupeId: "g1",
  groupeNom,
});

describe("perimetreTenant", () => {
  it("ouvre tout le parc et ne porte aucune attribution", () => {
    const perimetre = perimetreTenant();
    expect(perimetre.toutLeTenant).toBe(true);
    expect(perimetre.portee).toBe("tenant");
    expect(perimetre.attributions).toHaveLength(0);
    expect(peutVoirLogement(perimetre, "n-importe-quel")).toBe(true);
    expect(peutGererLogement(perimetre, "n-importe-quel")).toBe(true);
    expect(logementsVisibles(perimetre)).toBeNull();
  });
});

describe("construirePerimetre", () => {
  it("garde le niveau le plus fort quand plusieurs sources se recouvrent", () => {
    const perimetre = construirePerimetre("restreinte", [
      deGroupe("log-1", "lecture"),
      direct("log-1", "gestion"),
    ]);
    expect(niveauEffectif(perimetre, "log-1")).toBe("gestion");
  });

  it("un groupe en lecture ne dégrade pas un droit direct en gestion", () => {
    const perimetre = construirePerimetre("restreinte", [
      direct("log-1", "gestion"),
      deGroupe("log-1", "lecture"),
    ]);
    expect(niveauEffectif(perimetre, "log-1")).toBe("gestion");
  });

  it("ignore un niveau inconnu au lieu de le promouvoir", () => {
    const perimetre = construirePerimetre("restreinte", [
      {
        logementId: "log-1",
        niveau: "proprietaire" as unknown as AttributionLogement["niveau"],
        source: "utilisateur",
      },
    ]);
    expect(niveauEffectif(perimetre, "log-1")).toBeNull();
    expect(perimetre.niveaux.size).toBe(0);
  });

  it("ignore une attribution sans logement", () => {
    const perimetre = construirePerimetre("restreinte", [
      { logementId: "", niveau: "gestion", source: "utilisateur" },
    ]);
    expect(perimetre.niveaux.size).toBe(0);
  });

  it("une portée `tenant` reste ouverte même avec des attributions", () => {
    const perimetre = construirePerimetre("tenant", [direct("log-1", "lecture")]);
    expect(perimetre.toutLeTenant).toBe(true);
    expect(peutGererLogement(perimetre, "log-2")).toBe(true);
  });
});

describe("filtres de listes", () => {
  const perimetre = perimetreRestreint([
    direct("log-1", "lecture"),
    deGroupe("log-2", "gestion"),
  ]);

  it("ne garde que les logements du périmètre", () => {
    const logements = [
      { id: "log-1", nom: "A" },
      { id: "log-2", nom: "B" },
      { id: "log-3", nom: "C" },
    ];
    expect(filtrerParPerimetre(perimetre, logements).map((l) => l.id)).toEqual([
      "log-1",
      "log-2",
    ]);
  });

  it("filtre les réservations par leur logement", () => {
    const reservations = [
      { id: "r1", logementId: "log-1" },
      { id: "r2", logementId: "log-3" },
    ];
    expect(
      filtrerParLogement(perimetre, reservations).map((r) => r.id),
    ).toEqual(["r1"]);
  });

  it("une portée tenant renvoie tout, sans copier la référence", () => {
    const elements = [{ id: "log-1" }];
    const rendu = filtrerParPerimetre(perimetreTenant(), elements);
    expect(rendu).toEqual(elements);
    expect(rendu).not.toBe(elements);
  });

  it("liste les identifiants visibles pour un compte restreint", () => {
    expect(logementsVisibles(perimetre)?.sort()).toEqual(["log-1", "log-2"]);
  });
});

describe("refus explicites", () => {
  const restreint = perimetreRestreint([direct("log-1", "lecture")]);

  it("refuse la gestion d'un logement en lecture seule", () => {
    expect(() => exigerGestionLogement(restreint, "log-1")).toThrow(ErreurMetier);
  });

  it("refuse la lecture d'un logement hors périmètre", () => {
    expect(() => exigerLectureLogement(restreint, "log-2")).toThrow(ErreurMetier);
    try {
      exigerLectureLogement(restreint, "log-2");
    } catch (erreur) {
      expect((erreur as ErreurMetier).code).toBe("LOGEMENT_HORS_PERIMETRE");
    }
  });

  it("laisse passer un logement en gestion", () => {
    const gestion = perimetreRestreint([direct("log-1", "gestion")]);
    expect(() => exigerGestionLogement(gestion, "log-1")).not.toThrow();
  });

  it("refuse la création de logement à un compte restreint", () => {
    expect(() => exigerPorteeTenant(restreint)).toThrow(ErreurMetier);
    expect(() => exigerPorteeTenant(perimetreTenant())).not.toThrow();
  });
});

describe("validateurs de saisie", () => {  it("accepte les deux portées connues et refuse le reste", () => {
    expect(porteeLogementsValide("tenant")).toBe(true);
    expect(porteeLogementsValide("restreinte")).toBe(true);
    expect(porteeLogementsValide("totale")).toBe(false);
    expect(porteeLogementsValide("")).toBe(false);
  });

  it("accepte les deux niveaux d'accès connus et refuse le reste", () => {
    expect(niveauAccesValide("lecture")).toBe(true);
    expect(niveauAccesValide("gestion")).toBe(true);
    expect(niveauAccesValide("admin")).toBe(false);
    expect(niveauAccesValide("GESTION")).toBe(false);
  });
});

describe("resoudrePortee", () => {
  it("ne restreint jamais un administrateur", () => {
    expect(resoudrePortee("admin", "restreinte")).toEqual({
      portee: "tenant",
      forcee: true,
    });
    expect(resoudrePortee("super_admin", "restreinte").portee).toBe("tenant");
  });

  it("applique la portée lue aux autres rôles", () => {
    expect(resoudrePortee("hote", "restreinte").portee).toBe("restreinte");
    expect(resoudrePortee("hote", "tenant").portee).toBe("tenant");
  });
});

describe("resumerPerimetre", () => {
  it("décrit l'accès en une phrase", () => {
    expect(resumerPerimetre(perimetreTenant())).toBe("Tout le parc");
    expect(
      resumerPerimetre(
        perimetreRestreint([direct("log-1", "gestion"), direct("log-2", "lecture")]),
      ),
    ).toBe("2 logements autorisés");
    expect(resumerPerimetre(perimetreRestreint([]))).toBe(
      "0 logement autorisé",
    );
  });
});

describe("filtres et lecture", () => {
  it("filtre les objets porteurs d'un logementId, sans élargir", () => {
    const elements = [{ logementId: "log-1" }, { logementId: "log-2" }];
    expect(filtrerParLogement(perimetreTenant(), elements)).toHaveLength(2);
    expect(
      filtrerParLogement(
        perimetreRestreint([direct("log-1", "lecture")]),
        elements,
      ),
    ).toEqual([{ logementId: "log-1" }]);
  });

  it("autorise la lecture d'un logement du périmètre, refuse les autres", () => {
    expect(() =>
      exigerLectureLogement(perimetreTenant(), "log-1"),
    ).not.toThrow();
    expect(() =>
      exigerLectureLogement(
        perimetreRestreint([direct("log-1", "lecture")]),
        "log-1",
      ),
    ).not.toThrow();
    expect(() =>
      exigerLectureLogement(
        perimetreRestreint([direct("log-1", "lecture")]),
        "log-2",
      ),
    ).toThrow(ErreurMetier);
  });
});
