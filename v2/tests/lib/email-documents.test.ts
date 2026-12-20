import { describe, expect, it } from "vitest";
import { CATALOGUES_INVITE } from "@/lib/i18n/catalogues/invite";
import {
  messageFacture,
  messageRelanceFacture,
  messageReleve,
  type DonneesEmailFacture,
} from "@/lib/server/email-documents";

function normaliser(texte: string): string {
  return texte.replace(/[  ]/g, " ");
}

const FACTURE: DonneesEmailFacture = {
  numero: "FAC-2026-0042",
  clientNom: "Camille",
  montantTtcCentimes: 120_000,
  dateEmission: "2026-11-20",
  echeance: "2026-12-05",
  statut: "emise",
  lien: "https://lcd.test/facture/jeton",
  tenantNom: "LCD Parc",
};

describe("e-mails de documents", () => {
  it("compose la facture en français", () => {
    const message = messageFacture(FACTURE);
    expect(message.subject).toContain("FAC-2026-0042");
    expect(normaliser(message.text)).toContain("1 200,00 €");
    expect(message.text).toContain("Statut : émise");
    expect(message.text).toContain(FACTURE.lien);
  });

  it("compose la relance en français", () => {
    const message = messageRelanceFacture(FACTURE);
    expect(message.subject).toContain("Relance facture FAC-2026-0042");
    expect(normaliser(message.text)).toContain("1 200,00 €");
    expect(message.text).toContain("n’a pas encore été réglée");
  });

  it("compose le relevé propriétaire", () => {
    const message = messageReleve(
      {
        proprietaireNom: "Camille",
        periode: "2026-11-01 – 2026-11-30",
      },
      "fr",
    );
    expect(message.subject).toContain("Relevé propriétaire");
    expect(message.text).toContain("2026-11-01 – 2026-11-30");
  });

  it("traduit la facture en anglais sans placeholder résiduel", () => {
    const message = messageFacture(FACTURE, "en");
    expect(message.subject).toContain("Invoice FAC-2026-0042");
    expect(message.text).toContain("Status: issued");
    expect(message.text).not.toMatch(/[{}]/);
  });

  it("traduit le relevé en allemand", () => {
    const message = messageReleve(
      { proprietaireNom: "Camille", periode: "November 2026" },
      "de",
    );
    expect(message.subject).toContain("November 2026");
    expect(message.text).not.toMatch(/[{}]/);
  });

  it("aucun placeholder résiduel dans les 18 locales", () => {
    for (const code of Object.keys(CATALOGUES_INVITE)) {
      for (const message of [
        messageFacture(FACTURE, code),
        messageRelanceFacture(FACTURE, code),
        messageReleve(
          { proprietaireNom: "Camille", periode: "2026-11" },
          code,
        ),
      ]) {
        expect(message.subject.trim(), code).not.toBe("");
        expect(message.text.trim(), code).not.toBe("");
        expect(message.subject, code).not.toMatch(/[{}]/);
        expect(message.text, code).not.toMatch(/[{}]/);
        expect(message.text, code).not.toContain("undefined");
      }
    }
  });
});
