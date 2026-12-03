import { describe, expect, it } from "vitest";
import {
  appliquerOptout,
  canalValide,
  consentementAutorise,
  memeContact,
  statutFilValide,
  type FilVoyageur,
} from "@/domain/fil-voyageur";

/**
 * Fil voyageur — regroupement et consentements (couverture 100 %, FR-030).
 */

function fil(over: Partial<FilVoyageur> = {}): FilVoyageur {
  return {
    id: "f1",
    tenantId: "t1",
    logementId: null,
    reservationId: null,
    voyageurNom: "Camille",
    voyageurEmail: null,
    voyageurTelephone: null,
    langue: "fr",
    cleRegroupement: "email:autre@exemple.fr",
    consentements: { email: true, sms: false, whatsapp: false },
    statut: "ouvert",
    assigneA: null,
    dernierMessageAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...over,
  };
}

describe("memeContact", () => {
  it("regroupe par email insensible à la casse même si la clé diffère", () => {
    expect(
      memeContact(fil({ voyageurEmail: "[EMAIL_1]" }), {
        email: "[EMAIL_1]",
      }),
    ).toBe(true);
  });

  it("regroupe par téléphone normalisé", () => {
    expect(
      memeContact(fil({ voyageurTelephone: "0612345678" }), {
        telephone: "06 12 34 56 78",
      }),
    ).toBe(true);
  });

  it("ne regroupe jamais un contact sans clé exploitable", () => {
    expect(memeContact(fil(), {})).toBe(false);
  });
});

describe("consentementAutorise", () => {
  it("autorise les canaux sans consentement et applique sms/whatsapp", () => {
    const consentements = { email: true, sms: false, whatsapp: true };
    expect(consentementAutorise(consentements, "email")).toBe(true);
    expect(consentementAutorise(consentements, "sms")).toBe(false);
    expect(consentementAutorise(consentements, "whatsapp")).toBe(true);
    expect(consentementAutorise(consentements, "ota")).toBe(true);
  });
});

describe("appliquerOptout", () => {
  it("coupe le canal visé sans toucher aux autres", () => {
    const depart = { email: true, sms: true, whatsapp: true };
    expect(appliquerOptout(depart, "sms")).toEqual({
      email: true,
      sms: false,
      whatsapp: true,
    });
    expect(appliquerOptout(depart, "whatsapp")).toEqual({
      email: true,
      sms: true,
      whatsapp: false,
    });
    expect(appliquerOptout(depart, "email")).toEqual(depart);
  });
});

describe("canalValide et statutFilValide", () => {
  it("reconnaît les valeurs connues et refuse les autres", () => {
    expect(canalValide("whatsapp")).toBe(true);
    expect(canalValide("fax")).toBe(false);
    expect(statutFilValide("clos")).toBe(true);
    expect(statutFilValide("archive")).toBe(false);
  });
});
