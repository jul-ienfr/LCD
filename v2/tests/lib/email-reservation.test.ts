import { describe, expect, it } from "vitest";
import {
  lienGestion,
  messageAnnulation,
  messageConfirmation,
  messageDemandeAvis,
  messageRelancePaiement,
  type DonneesEmailReservation,
} from "@/lib/server/email-reservation";

function normaliser(texte: string): string {
  return texte.replace(/[  ]/g, " ");
}

const DONNEES: DonneesEmailReservation = {
  ref: "DIR-2026-0001",
  clientNom: "Camille",
  logementNom: "Villa Océan",
  debut: "2026-12-20",
  fin: "2026-12-27",
  voyageurs: 4,
  totalCentimes: 120_000,
  acompteCentimes: 36_000,
  soldeCentimes: 84_000,
  lienGestion: "https://lcd.test/reserver/DIR-2026-0001?tenant=demo",
  echeances: [
    { type: "acompte", montantCentimes: 36_000, exigibleLe: "2026-11-20" },
    { type: "solde", montantCentimes: 84_000, exigibleLe: "2026-11-20" },
  ],
};

describe("emails de réservation", () => {
  it("compose le lien de gestion sans double slash", () => {
    expect(lienGestion("https://lcd.test/", "DIR 1", "démo")).toBe(
      "https://lcd.test/reserver/DIR%201?tenant=d%C3%A9mo",
    );
  });

  it("conserve la langue du voyageur dans le lien de gestion", () => {
    expect(lienGestion("https://lcd.test", "DIR-1", "demo", "en")).toBe(
      "https://lcd.test/reserver/DIR-1?tenant=demo&lang=en",
    );
  });

  it("confirme la réservation avec les échéances", () => {
    const message = messageConfirmation(DONNEES);
    const texte = normaliser(message.text);
    expect(message.subject).toContain("DIR-2026-0001");
    expect(texte).toContain("1 200,00 €");
    expect(texte).toContain("Acompte : 360,00 €");
    expect(texte).toContain("- Solde : 840,00 € le");
    expect(texte).toContain(DONNEES.lienGestion);
  });

  it("relance une échéance en retard", () => {
    const message = messageRelancePaiement(
      DONNEES,
      DONNEES.echeances![1]!,
      -3,
    );
    expect(message.subject).toContain("en retard depuis 3 jours");
    expect(normaliser(message.text)).toContain("Solde de 840,00 €");
  });

  it("annonce l'annulation et le remboursement", () => {
    const message = messageAnnulation(DONNEES, 36_000, "Annulation voyageur");
    expect(message.subject).toContain("annulée");
    expect(normaliser(message.text)).toContain("360,00 €");
    expect(message.text).toContain("Annulation voyageur");
  });

  it("compose la demande d'avis avec le lien", () => {
    const message = messageDemandeAvis({
      clientNom: "Camille",
      lienGestion: DONNEES.lienGestion,
    });
    expect(message.subject).toContain("avis");
    expect(message.text).toContain(DONNEES.lienGestion);
  });

  it("traduit l'e-mail en anglais", () => {
    const message = messageConfirmation(DONNEES, "en");
    expect(message.subject).toContain("Booking DIR-2026-0001 confirmed");
    expect(message.text).toContain("Your booking DIR-2026-0001");
    expect(message.text).toContain("guests");
  });

  it("traduit l'e-mail en allemand", () => {
    const message = messageConfirmation(DONNEES, "de");
    expect(message.subject).toContain("DIR-2026-0001");
    expect(message.subject.toLowerCase()).toContain("bestätigt");
    expect(message.text).toContain("Villa Océan");
  });

  it("traduit l'e-mail en arabe et garde les nombres", () => {
    const message = messageConfirmation(DONNEES, "ar");
    expect(message.subject).toContain("DIR-2026-0001");
    expect(message.text).toContain("Villa Océan");
  });

  it("retombe sur le français pour une langue inconnue", () => {
    const message = messageConfirmation(DONNEES, "xx");
    expect(message.subject).toContain("confirmée");
  });
});
