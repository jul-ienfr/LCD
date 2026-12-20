import { describe, expect, it } from "vitest";
import { CATALOGUES_INVITE } from "@/lib/i18n/catalogues/invite";
import {
  messageAnnulation,
  messageConfirmation,
  messageDemandeAvis,
  messagePanierAbandonne,
  messageRelancePaiement,
} from "@/lib/server/email-reservation";

const donnees = {
  ref: "LCD-2026-001",
  clientNom: "Camille",
  logementNom: "Villa Océan",
  debut: "2026-12-20",
  fin: "2026-12-27",
  voyageurs: 3,
  totalCentimes: 120_000,
  acompteCentimes: 36_000,
  soldeCentimes: 84_000,
  lienGestion: "https://lcd.test/reserver/LCD-2026-001",
  echeances: [
    { type: "acompte", montantCentimes: 36_000, exigibleLe: "2026-12-01" },
    { type: "solde", montantCentimes: 84_000, exigibleLe: "2026-12-15" },
  ],
};

describe("rendu localisé des e-mails — aucun placeholder résiduel", () => {
  for (const code of Object.keys(CATALOGUES_INVITE)) {
    it(`${code} : aucun placeholder résiduel`, () => {
      const messages = [
        messageConfirmation(donnees, code),
        messageRelancePaiement(donnees, donnees.echeances[0]!, 3, code),
        messageRelancePaiement(donnees, donnees.echeances[0]!, 0, code),
        messageRelancePaiement(donnees, donnees.echeances[0]!, -3, code),
        messageAnnulation(donnees, 36_000, "Annulation demandée", code),
        messagePanierAbandonne(donnees, code),
        messageDemandeAvis(donnees, code),
      ];
      for (const message of messages) {
        expect(message.subject.trim(), code).not.toBe("");
        expect(message.text.trim(), code).not.toBe("");
        expect(message.text, code).not.toMatch(/[{}]/);
        expect(message.subject, code).not.toMatch(/[{}]/);
        expect(message.text, code).not.toContain("undefined");
      }
    });
  }
});
