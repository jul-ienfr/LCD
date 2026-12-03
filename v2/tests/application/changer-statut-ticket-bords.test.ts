import { describe, expect, it } from "vitest";
import type { TicketRepository } from "@/application/ports/ticket-repository";
import { ChangerStatutTicket } from "@/application/use-cases/changer-statut-ticket";
import { CreerTicket } from "@/application/use-cases/creer-ticket";
import { courriel, INCONNU, TENANT } from "../helpers/identifiants-bords";
import { TicketRepositoryMemoire } from "../helpers/ticket-repository-memoire";

const tenantId = TENANT;

async function creerTicket(repo: TicketRepositoryMemoire) {
  const resultat = await new CreerTicket(repo).executer({
    tenantId,
    createdByUserId: "user-1",
    ref: "SUP-9001",
    sujet: "Problème WiFi",
    priorite: "haute",
    message: "Le WiFi ne fonctionne plus.",
    auteurLabel: courriel("client"),
  });
  return resultat.ticket;
}

describe("ChangerStatutTicket — bords", () => {
  it("refuse un ticket introuvable", async () => {
    await expect(
      new ChangerStatutTicket(new TicketRepositoryMemoire()).executer({
        tenantId,
        ticketId: INCONNU,
        statut: "en_cours",
      }),
    ).rejects.toMatchObject({ code: "TICKET_INVALIDE" });
  });

  it("ne change rien si le statut est déjà le statut courant", async () => {
    const repo = new TicketRepositoryMemoire();
    const ticket = await creerTicket(repo);
    const resultat = await new ChangerStatutTicket(repo).executer({
      tenantId,
      ticketId: ticket.id,
      statut: "ouvert",
    });
    expect(resultat.id).toBe(ticket.id);
    expect(resultat.statut).toBe("ouvert");
  });

  it("refuse quand la mise à jour retourne null", async () => {
    const memo = new TicketRepositoryMemoire();
    const ticket = await creerTicket(memo);
    const repo: TicketRepository = {
      creer: memo.creer.bind(memo),
      lister: memo.lister.bind(memo),
      trouverParId: memo.trouverParId.bind(memo),
      listerMessages: memo.listerMessages.bind(memo),
      ajouterMessage: memo.ajouterMessage.bind(memo),
      changerStatut: async () => null,
    };
    await expect(
      new ChangerStatutTicket(repo).executer({
        tenantId,
        ticketId: ticket.id,
        statut: "en_cours",
      }),
    ).rejects.toMatchObject({ code: "TICKET_INVALIDE" });
  });
});
