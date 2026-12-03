import { describe, expect, it } from "vitest";
import { AjouterMessageTicket } from "@/application/use-cases/ajouter-message-ticket";
import { CreerTicket } from "@/application/use-cases/creer-ticket";
import { TicketRepositoryMemoire } from "../helpers/ticket-repository-memoire";

const tenantId = "[CARD_1]-8111-111111111111";

async function contexte() {
  const repo = new TicketRepositoryMemoire();
  const { ticket } = await new CreerTicket(repo).executer({
    tenantId,
    createdByUserId: "user-1",
    ref: "TCK-0001",
    sujet: "Clé cassée",
    priorite: "normale",
    message: "La clé ne tourne plus.",
    auteurLabel: "Julie",
  });
  return { repo, ticket };
}

describe("AjouterMessageTicket", () => {
  it("ajoute un message normalisé au ticket", async () => {
    const { repo, ticket } = await contexte();
    const message = await new AjouterMessageTicket(repo).executer({
      tenantId,
      ticketId: ticket.id,
      auteurUserId: null,
      auteurLabel: "Support",
      contenu: "  Nous intervenons demain.  ",
    });

    expect(message.contenu).toBe("Nous intervenons demain.");
    expect(message.auteurUserId).toBeNull();
    expect(await repo.listerMessages(tenantId, ticket.id)).toHaveLength(2);
  });

  it("refuse un message trop court", async () => {
    const { repo, ticket } = await contexte();
    await expect(
      new AjouterMessageTicket(repo).executer({
        tenantId,
        ticketId: ticket.id,
        auteurUserId: null,
        auteurLabel: "Support",
        contenu: "  x  ",
      }),
    ).rejects.toMatchObject({ code: "TICKET_INVALIDE" });
  });

  it("refuse un ticket introuvable", async () => {
    const { repo } = await contexte();
    await expect(
      new AjouterMessageTicket(repo).executer({
        tenantId,
        ticketId: "absent",
        auteurUserId: null,
        auteurLabel: "Support",
        contenu: "Message valide.",
      }),
    ).rejects.toMatchObject({ code: "TICKET_INVALIDE" });
  });
});
