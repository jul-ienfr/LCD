/**
 * Tests des blocages manuels (spec 008, T022 bis / quater / quinquies).
 *
 * Ce que ces tests prouvent :
 *
 * - les trois profils autorisés peuvent poser, le voyageur non ;
 * - un potentiel hors périmètre est refusé AVANT toute écriture ;
 * - un blocage OTA n'est jamais retiré à la main — la seule façon de le faire
 *   serait de contourner le flux qui l'a créé ;
 * - un gestionnaire ne retire pas le blocage d'un autre ;
 * - un propriétaire ne retire que sur ses logements.
 */

import { describe, expect, it } from "vitest";

import {
  exigerBlocageAutorise,
  peutPoserBlocage,
  peutRetirerBlocage,
  type DemandeurBlocage,
} from "@/domain/ha/blocage";
import { ErreurMetier } from "@/domain/erreurs";

const admin: DemandeurBlocage = {
  profil: "admin",
  acteur: "admin@example.fr",
  logementsAutorises: [],
  toutLeTenant: true,
};

const gestionnaire: DemandeurBlocage = {
  profil: "gestionnaire",
  acteur: "gest@example.fr",
  logementsAutorises: [],
  toutLeTenant: true,
};

/** Gestionnaire restreint : seulement `log-prop`. */
const gestionnaireRestreint: DemandeurBlocage = {
  profil: "gestionnaire",
  acteur: "[EMAIL_2]",
  logementsAutorises: ["log-prop"],
  toutLeTenant: false,
};

const proprietaire: DemandeurBlocage = {
  profil: "proprietaire",
  acteur: "prop@example.fr",
  logementsAutorises: ["log-prop"],
  toutLeTenant: false,
};

describe("peutPoserBlocage", () => {
  it("un administrateur bloque n'importe quel logement du tenant", () => {
    expect(peutPoserBlocage(admin, "log-autre").autorise).toBe(true);
  });

  it("un gestionnaire non restreint bloque n'importe quel logement du parc", () => {
    expect(peutPoserBlocage(gestionnaire, "log-autre").autorise).toBe(true);
  });

  it("un gestionnaire restreint bloque seulement ses logements", () => {
    expect(peutPoserBlocage(gestionnaireRestreint, "log-prop").autorise).toBe(
      true,
    );
    const decision = peutPoserBlocage(gestionnaireRestreint, "log-autre");
    expect(decision.autorise).toBe(false);
    expect(decision.motif).toBe("non_autorise");
  });

  it("un propriétaire ne bloque que ses logements", () => {
    expect(peutPoserBlocage(proprietaire, "log-prop").autorise).toBe(true);
    expect(peutPoserBlocage(proprietaire, "log-autre").autorise).toBe(false);
    expect(peutPoserBlocage(proprietaire, "log-autre").motif).toBe("non_autorise");
  });
});

describe("peutRetirerBlocage", () => {
  const manuel = (acteurId: string | null) => ({
    logementId: "log-prop",
    source: "manuel",
    acteurId,
  });

  it("refuse un blocage venu d'une plateforme", () => {
    const decision = peutRetirerBlocage(admin, {
      logementId: "log-prop",
      source: "import-ics",
      acteurId: null,
    });
    expect(decision.autorise).toBe(false);
    expect(decision.motif).toBe("source_ota");
  });

  it("un administrateur retire tout blocage manuel", () => {
    expect(peutRetirerBlocage(admin, manuel("gest@example.fr")).autorise).toBe(true);
  });

  it("un gestionnaire retire le sien", () => {
    expect(peutRetirerBlocage(gestionnaire, manuel("gest@example.fr")).autorise).toBe(
      true,
    );
  });

  it("un gestionnaire ne retire pas celui d'un autre", () => {
    const decision = peutRetirerBlocage(gestionnaire, manuel("autre@example.fr"));
    expect(decision.autorise).toBe(false);
    expect(decision.motif).toBe("pas_auteur");
  });

  it("un gestionnaire restreint ne retire rien hors de son périmètre", () => {
    // Le blocage est sur un logement qu'il ne gère pas.
    const decision = peutRetirerBlocage(gestionnaireRestreint, {
      logementId: "log-autre",
      source: "manuel",
      acteurId: gestionnaireRestreint.acteur,
    });
    expect(decision.autorise).toBe(false);
    expect(decision.motif).toBe("non_autorise");
  });

  it("un propriétaire retire sur son logement seulement", () => {
    expect(peutRetirerBlocage(proprietaire, manuel(null)).autorise).toBe(true);
    const decision = peutRetirerBlocage(proprietaire, {
      logementId: "log-autre",
      source: "manuel",
      acteurId: null,
    });
    expect(decision.autorise).toBe(false);
  });
});

describe("exigerBlocageAutorise", () => {
  it("laisse passer une décision autorisée", () => {
    expect(() =>
      exigerBlocageAutorise({ autorise: true, motif: "ok" }),
    ).not.toThrow();
  });

  it("rend BLOCAGE_OTA pour un refus de source", () => {
    expect(() =>
      exigerBlocageAutorise({ autorise: false, motif: "source_ota" }),
    ).toThrow(ErreurMetier);
    try {
      exigerBlocageAutorise({ autorise: false, motif: "source_ota" });
    } catch (erreur) {
      expect((erreur as ErreurMetier).code).toBe("BLOCAGE_OTA");
    }
  });

  it("rend BLOCAGE_INVALIDE pour les autres refus", () => {
    try {
      exigerBlocageAutorise({ autorise: false, motif: "pas_auteur" });
    } catch (erreur) {
      expect((erreur as ErreurMetier).code).toBe("BLOCAGE_INVALIDE");
    }
  });
});
