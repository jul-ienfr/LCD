import { describe, expect, it } from "vitest";
import { EnregistrerBrouillonAssistant } from "@/application/use-cases/enregistrer-brouillon";
import { PreparerMessageVoyageur } from "@/application/use-cases/message-voyageur";
import { ConsommationsAssistantRepositoryMemoire } from "../helpers/consommations-assistant-repository-memoire";
import { LogementRepositoryMemoire } from "../helpers/logement-repository-memoire";
import { MessagesVoyageurRepositoryMemoire } from "../helpers/messages-voyageur-repository-memoire";

const TEXTE =
  "Bonjour Camille, votre séjour approche. L’arrivée est possible dès 14 h.";

async function preparer() {
  const logements = new LogementRepositoryMemoire();
  const logement = await logements.creer({
    tenantId: "t1",
    code: "loft",
    nom: "Loft Bastille",
  });
  const messages = new MessagesVoyageurRepositoryMemoire();
  const consommations = new ConsommationsAssistantRepositoryMemoire();
  const preparer = new PreparerMessageVoyageur(messages, logements);
  return {
    logement,
    messages,
    consommations,
    cas: new EnregistrerBrouillonAssistant(preparer, messages, consommations),
  };
}

const base = {
  tenantId: "t1",
  intention: "arrivee",
  ton: "chaleureux",
  canal: "email",
  voyageur: "Camille",
  details: "Arrivée dès 14 h.",
  texte: TEXTE,
};

describe("EnregistrerBrouillonAssistant — bords", () => {
  it("refuse une intention inconnue", async () => {
    const { logement, messages, cas } = await preparer();
    await expect(
      cas.executer({ ...base, logementId: logement.id, intention: "inconnue" }),
    ).rejects.toMatchObject({ code: "ASSISTANT_INVALIDE" });
    expect(messages.items).toHaveLength(0);
  });

  it("refuse un ton inconnu", async () => {
    const { logement, messages, cas } = await preparer();
    await expect(
      cas.executer({ ...base, logementId: logement.id, ton: "sarcastique" }),
    ).rejects.toMatchObject({ code: "ASSISTANT_INVALIDE" });
    expect(messages.items).toHaveLength(0);
  });

  it("accepte un brouillon sans voyageur ni détails", async () => {
    const { logement, messages, cas } = await preparer();
    const message = await cas.executer({
      tenantId: "t1",
      intention: "arrivee",
      ton: "chaleureux",
      canal: "email",
      logementId: logement.id,
      texte: TEXTE,
    });
    expect(message.statut).toBe("brouillon");
    expect(messages.items).toHaveLength(1);
  });
});
