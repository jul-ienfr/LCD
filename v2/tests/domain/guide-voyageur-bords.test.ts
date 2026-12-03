import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  expirationLienGuide,
  resoudreContenuSection,
  verifierLienGuide,
  type GuideVoyageur,
} from "@/domain/guide-voyageur";

/**
 * Guide voyageur — branches de bord (couverture 100 %).
 */
const SECRET = "secret-guide-voyageur-suffisamment-long";

describe("guide-voyageur : bords", () => {
  it("retourne null pour une section totalement absente", () => {
    const guide: GuideVoyageur = {
      logementId: "logement-1",
      langueParDefaut: "fr",
      sections: {},
      telUrgence: null,
    };
    expect(resoudreContenuSection(guide, "wifi", "fr")).toBeNull();
  });

  it("retombe sur le français quand ni la langue demandée ni le défaut n'existent", () => {
    const guide: GuideVoyageur = {
      logementId: "logement-1",
      langueParDefaut: "en",
      sections: {
        arrivee: {
          fr: { langue: "fr", titre: "Arrivée", corps: "Adresse" },
        },
      },
      telUrgence: null,
    };
    expect(resoudreContenuSection(guide, "arrivee", "es")?.titre).toBe(
      "Arrivée",
    );
  });

  it("retourne null quand ni la langue, ni le défaut, ni le français n'existent", () => {
    const guide: GuideVoyageur = {
      logementId: "logement-1",
      langueParDefaut: "en",
      sections: {
        wifi: {
          de: { langue: "de", titre: "WLAN", corps: "Passwort" },
        },
      },
      telUrgence: null,
    };
    expect(resoudreContenuSection(guide, "wifi", "es")).toBeNull();
  });

  it("retourne null quand un contenu bien signé n'est pas du JSON valide", () => {
    const charge = Buffer.from("pas-du-json", "utf8").toString("base64url");
    const signature = createHmac("sha256", SECRET)
      .update(charge)
      .digest("base64url");
    expect(verifierLienGuide(SECRET, `${charge}.${signature}`)).toBeNull();
  });

  it("garde la durée minimale même pour un séjour lointain déjà passé", () => {
    const maintenant = Date.parse("2026-01-01T00:00:00.000Z");
    // Un séjour terminé il y a longtemps : la durée minimale de 60 jours gagne.
    const exp = expirationLienGuide("2020-01-01", 30, maintenant);
    expect(exp).toBe(
      Math.floor((maintenant + 60 * 24 * 60 * 60 * 1000) / 1000),
    );
  });
});