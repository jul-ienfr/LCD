import { describe, expect, it } from "vitest";
import {
  campagneDepuisParametres,
  consentementPour,
  normaliserEvenementSuivi,
  serialiserConsentement,
  validerConfigurationSuivi,
} from "@/domain/suivi";
import { ErreurMetier } from "@/domain/erreurs";

/**
 * Suivi — refus, masquage PII et normalisation (couverture 100 %, FR-030).
 */

describe("consentementPour", () => {
  it("lit la catégorie demandée et refuse un consentement absent", () => {
    expect(consentementPour(null, "mesure")).toBe(false);
    expect(
      consentementPour(
        { version: "2026-11", mesure: true, publicite: false },
        "mesure",
      ),
    ).toBe(true);
    expect(
      consentementPour(
        { version: "2026-11", mesure: true, publicite: false },
        "publicite",
      ),
    ).toBe(false);
  });

  it("sérialise un consentement sans publicité", () => {
    expect(
      serialiserConsentement({ version: "2026-11", mesure: true, publicite: false }),
    ).toBe("v1.m1.p0");
    expect(
      serialiserConsentement({ version: "2026-11", mesure: false, publicite: true }),
    ).toBe("v1.m0.p1");
  });
});

describe("validerConfigurationSuivi — URL Matomo", () => {
  it("refuse une URL illisible", () => {
    expect(() =>
      validerConfigurationSuivi({ mesure: { matomoUrl: "pas-une-url" } }),
    ).toThrow(ErreurMetier);
  });

  it("refuse une URL non HTTPS ou avec identifiants", () => {
    expect(() =>
      validerConfigurationSuivi({
        mesure: { matomoUrl: "http://matomo.example" },
      }),
    ).toThrow(ErreurMetier);
    expect(() =>
      validerConfigurationSuivi({
        mesure: { matomoUrl: "https://user:secret@matomo.example" },
      }),
    ).toThrow(ErreurMetier);
  });

  it("accepte une URL HTTPS et retire la barre finale", () => {
    const configuration = validerConfigurationSuivi({
      mesure: { matomoUrl: "https://matomo.example/" },
    });
    expect(configuration.mesure.matomoUrl).toBe("https://matomo.example");
  });

  it("ignore un identifiant non textuel", () => {
    const configuration = validerConfigurationSuivi({
      mesure: { ga4Id: 42 as unknown as string },
    });
    expect(configuration.mesure.ga4Id).toBeNull();
  });

  it("ignore un identifiant fait d'espaces", () => {
    const configuration = validerConfigurationSuivi({
      mesure: { ga4Id: "   " },
    });
    expect(configuration.mesure.ga4Id).toBeNull();
  });

  it("normalise un identifiant textuel valide", () => {
    const configuration = validerConfigurationSuivi({
      mesure: { ga4Id: "  G-ABC123  " },
      publicite: { metaPixelId: "1234567890" },
    });
    expect(configuration.mesure.ga4Id).toBe("G-ABC123");
    expect(configuration.publicite.metaPixelId).toBe("1234567890");
  });
});

describe("campagneDepuisParametres", () => {
  it("ne retient que les paramètres connus et non vides", () => {
    const parametres = new URLSearchParams({
      utm_source: "google",
      utm_medium: "  ",
      gclid: "abc",
      inconnu: "x",
    });
    expect(campagneDepuisParametres(parametres)).toEqual({
      source: "google",
      gclid: "abc",
    });
  });
});

describe("normaliserEvenementSuivi — refus", () => {
  it("refuse une entrée absente ou non-objet", () => {
    expect(() => normaliserEvenementSuivi(null)).toThrow(ErreurMetier);
    expect(() => normaliserEvenementSuivi("texte")).toThrow(ErreurMetier);
  });
});

describe("normaliserEvenementSuivi — champs optionnels", () => {
  it("accepte page par défaut et nom par défaut dérivé du type", () => {
    const evenement = normaliserEvenementSuivi(
      { type: "clic" },
      { pageParDefaut: "/tarifs" },
    );
    expect(evenement.page).toBe("/tarifs");
    expect(evenement.nom).toBe("clic");
    expect(evenement.metadata).toEqual({});
  });

  it("ignore une campagne non-objet et une métadonnée de clé vide", () => {
    const evenement = normaliserEvenementSuivi({
      type: "page_vue",
      page: "/",
      campagne: "chaîne",
      metadata: { "   ": "valeur", fin: 1 },
    });
    expect(evenement.campagne).toEqual({});
    expect(evenement.metadata).toEqual({ fin: 1 });
  });

  it("retient les paramètres de campagne connus et écarte les autres", () => {
    const evenement = normaliserEvenementSuivi({
      type: "page_vue",
      page: "/",
      campagne: {
        utm_source: "google",
        utm_medium: "",
        gclid: "abc",
        utm_inconnu: "x",
      },
    });
    expect(evenement.campagne).toEqual({ source: "google", gclid: "abc" });
  });

  it("masque les e-mails et numéros, et tronque les textes", () => {
    const evenement = normaliserEvenementSuivi({
      type: "conversion",
      page: "/merci",
      nom: "Contact camille@example.fr au 0612345678",
      metadata: {
        message: "Écrire à camille@example.fr",
        drapeau: true,
        infini: Number.POSITIVE_INFINITY,
      },
    });
    expect(evenement.nom).toContain("[e-mail masqué]");
    expect(evenement.nom).toContain("[numéro masqué]");
    expect(evenement.metadata).toEqual({
      message: "Écrire à [e-mail masqué]",
      drapeau: true,
    });
  });

  it("rejette une page relative à protocole ou un type inconnu", () => {
    expect(() =>
      normaliserEvenementSuivi({ type: "clic", page: "//evil.example" }),
    ).toThrow(ErreurMetier);
    expect(() => normaliserEvenementSuivi({ type: "inconnu" })).toThrow(
      ErreurMetier,
    );
  });
});
