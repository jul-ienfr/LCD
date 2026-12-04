import { describe, expect, it } from "vitest";
import {
  exigerBlocageAutorise,
  peutPoserBlocage,
  peutRetirerBlocage,
  type DemandeurBlocage,
} from "@/domain/ha/blocage";
import { ErreurMetier } from "@/domain/erreurs";

/**
 * Blocages HA — refus sans profil connu (couverture 100 %, spec 008).
 */

const inconnu = {
  profil: "voyageur" as unknown as DemandeurBlocage["profil"],
  acteur: "u1",
  logementsAutorises: [],
  toutLeTenant: false,
} satisfies DemandeurBlocage;

describe("blocage — profil hors politique", () => {
  it("refuse de poser pour un profil non listé", () => {
    expect(peutPoserBlocage(inconnu, "log-1")).toEqual({
      autorise: false,
      motif: "non_autorise",
    });
  });

  it("refuse de retirer pour un profil non listé", () => {
    expect(
      peutRetirerBlocage(inconnu, {
        logementId: "log-1",
        source: "manuel",
        acteurId: "u1",
      }),
    ).toEqual({ autorise: false, motif: "non_autorise" });
  });
});

describe("exigerBlocageAutorise — messages", () => {
  it("laisse passer une décision autorisée", () => {
    expect(() =>
      exigerBlocageAutorise({ autorise: true, motif: "ok" }),
    ).not.toThrow();
  });

  it("refuse un blocage OTA avec son code dédié", () => {
    expect(() =>
      exigerBlocageAutorise({ autorise: false, motif: "source_ota" }),
    ).toThrow(ErreurMetier);
  });

  it("refuse un blocage posé par un autre", () => {
    expect(() =>
      exigerBlocageAutorise({ autorise: false, motif: "pas_auteur" }),
    ).toThrow(ErreurMetier);
  });

  it("refuse un logement hors périmètre", () => {
    expect(() =>
      exigerBlocageAutorise({ autorise: false, motif: "non_autorise" }),
    ).toThrow(ErreurMetier);
  });
});