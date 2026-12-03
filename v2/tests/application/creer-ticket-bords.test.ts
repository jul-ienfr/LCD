import { describe, expect, it } from "vitest";
import { CreerTicket } from "@/application/use-cases/creer-ticket";
import { TicketRepositoryMemoire } from "../helpers/ticket-repository-memoire";

const tenantId = "t-ticket0001";

const base = {
  tenantId,
  createdByUserId: "user-1",
  ref: "SUP-0100",
  sujet: "Problème de chauffage",
  priorite: "normale" as const,
  message: "Le chauffage ne démarre pas.",
  auteurLabel: "Camille",
};

function cas() {
  return new CreerTicket(new TicketRepositoryMemoire());
}

describe("CreerTicket — validations complémentaires", () => {
  it("refuse une référence invalide", async () => {
    await expect(
      cas().executer({ ...base, ref: "x" }),
    ).rejects.toMatchObject({ code: "TICKET_INVALIDE" });
  });

  it("refuse un sujet trop court", async () => {
    await expect(
      cas().executer({ ...base, sujet: "ab" }),
    ).rejects.toMatchObject({ code: "TICKET_INVALIDE" });
  });

  it("refuse un message trop court", async () => {
    await expect(
      cas().executer({ ...base, message: "a" }),
    ).rejects.toMatchObject({ code: "TICKET_INVALIDE" });
  });

  it("refuse une priorité inconnue", async () => {
    await expect(
      cas().executer({ ...base, priorite: "critique" as never }),
    ).rejects.toMatchObject({ code: "TICKET_INVALIDE" });
  });
});
