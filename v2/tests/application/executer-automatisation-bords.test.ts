import { describe, expect, it } from "vitest";
import type { Automatisation } from "@/domain/automatisation-message";
import type { CanalFil } from "@/domain/fil-voyageur";
import {
  ExecuterAutomatisation,
  variablesAutomatisation,
  type ContexteReservationMessage,
} from "@/application/use-cases/executer-automatisation";
import { OuvrirFil } from "@/application/use-cases/ouvrir-fil";
import { AutomatisationsRepositoryMemoire } from "../helpers/automatisations-repository-memoire";
import { FilsVoyageurRepositoryMemoire } from "../helpers/fils-voyageur-repository-memoire";

const TENANT = "11111111-1111-4111-8111-111111111111";

function automatisation(
  overrides: Partial<Automatisation> = {},
): Automatisation {
  const maintenant = new Date();
  return {
    id: "auto-1",
    tenantId: TENANT,
    code: "rappel",
    libelle: "Rappel avant arrivée",
    declencheur: "j-7",
    canal: "email",
    sujet: null,
    modele: "Bonjour {{voyageur}}, votre séjour au {{logement}} approche.",
    conditions: {},
    actif: true,
    createdAt: maintenant,
    updatedAt: maintenant,
    ...overrides,
  };
}

function contexte(
  overrides: Partial<ContexteReservationMessage> = {},
): ContexteReservationMessage {
  return {
    reservationId: "resa-1",
    reference: "RES1",
    logementId: "log-1",
    logementNom: "Villa A",
    clientNom: "Camille Martin",
    clientEmail: "camille@example.test",
    arrivee: "2026-12-10",
    depart: "2026-12-15",
    nuits: 5,
    statutReservation: "confirmee",
    ...overrides,
  };
}

function cas() {
  const automatisations = new AutomatisationsRepositoryMemoire();
  const fils = new FilsVoyageurRepositoryMemoire();
  const executer = new ExecuterAutomatisation(
    automatisations,
    fils,
    new OuvrirFil(fils),
  );
  return { automatisations, fils, executer };
}

describe("ExecuterAutomatisation", () => {
  it("refuse une automatisation désactivée", async () => {
    const { executer } = cas();
    await expect(
      executer.executer({
        tenantId: TENANT,
        automatisation: automatisation({ actif: false }),
        contexte: contexte(),
      }),
    ).rejects.toMatchObject({ code: "AUTOMATISATION_INVALIDE" });
  });

  it("refuse un canal inconnu", async () => {
    const { executer } = cas();
    await expect(
      executer.executer({
        tenantId: TENANT,
        automatisation: automatisation({ canal: "bidon" as CanalFil }),
        contexte: contexte(),
      }),
    ).rejects.toMatchObject({ code: "AUTOMATISATION_INVALIDE" });
  });

  it("n'exécute rien quand les conditions ne sont pas remplies", async () => {
    const { executer, automatisations } = cas();
    const resultat = await executer.executer({
      tenantId: TENANT,
      automatisation: automatisation({ conditions: { nuitsMin: 10 } }),
      contexte: contexte({ nuits: 2 }),
    });

    expect(resultat).toBeNull();
    expect(automatisations.executions).toHaveLength(0);
  });

  it("retourne l'exécution déjà tracée sans en créer une nouvelle", async () => {
    const { automatisations, executer } = cas();
    await automatisations.creerExecution({
      tenantId: TENANT,
      automatisationId: "auto-1",
      reservationId: "resa-1",
      ref: "auto-rappel-RES1-j7",
      statut: "brouillon",
      messageId: "message-existant",
    });

    const resultat = await executer.executer({
      tenantId: TENANT,
      automatisation: automatisation(),
      contexte: contexte(),
    });

    expect(resultat).toMatchObject({
      statut: "deja_executee",
      messageId: "message-existant",
      contenu: null,
    });
  });

  it("crée un brouillon dans le fil pour un canal e-mail", async () => {
    const { executer, automatisations, fils } = cas();
    const resultat = await executer.executer({
      tenantId: TENANT,
      automatisation: automatisation(),
      contexte: contexte({
        clientTelephone: undefined,
        langue: undefined,
        lienGuide: "https://guide.example.test/villa",
        lienAvis: "https://avis.example.test/villa",
      }),
    });

    expect(resultat).toMatchObject({
      statut: "brouillon",
      variablesManquantes: [],
    });
    expect(resultat?.contenu).toContain("Camille Martin");
    expect(resultat?.messageId).toBeTruthy();
    expect(fils.messages).toHaveLength(1);
    expect(fils.messages[0]?.destinataire).toBe("camille@example.test");
    expect(fils.messages[0]?.statut).toBe("brouillon");
    expect(automatisations.executions).toHaveLength(1);
  });

  it("réutilise un message déjà préparé pour la même référence", async () => {
    const { executer, fils } = cas();
    const fil = await fils.creer({
      tenantId: TENANT,
      voyageurNom: "Camille Martin",
      voyageurEmail: "camille@example.test",
      cleRegroupement: "email:camille@example.test",
    });
    const existant = await fils.creerMessage({
      tenantId: TENANT,
      filId: fil.id,
      ref: "auto-rappel-RES1-j7",
      canal: "email",
      sens: "sortant",
      contenu: "Déjà préparé.",
    });

    const resultat = await executer.executer({
      tenantId: TENANT,
      automatisation: automatisation(),
      contexte: contexte(),
    });

    expect(resultat?.messageId).toBe(existant.id);
    // Aucun second message n'a été créé.
    expect(fils.messages).toHaveLength(1);
  });

  it("respecte l'opt-out du canal SMS et trace une exécution ignorée", async () => {
    const { executer, automatisations, fils } = cas();
    const resultat = await executer.executer({
      tenantId: TENANT,
      automatisation: automatisation({ canal: "sms" }),
      contexte: contexte({ clientTelephone: "0612345678", langue: "en" }),
    });

    expect(resultat).toMatchObject({
      statut: "ignore",
      messageId: null,
      contenu: null,
    });
    expect(fils.messages).toHaveLength(0);
    expect(automatisations.executions[0]?.statut).toBe("ignore");
  });

  it("adresse le message au téléphone pour un canal non e-mail", async () => {
    const { executer, fils } = cas();
    const resultat = await executer.executer({
      tenantId: TENANT,
      automatisation: automatisation({ canal: "interne" }),
      contexte: contexte({
        clientTelephone: "06 12 34 56 78",
        langue: "en",
      }),
    });

    expect(resultat?.statut).toBe("brouillon");
    expect(fils.messages[0]?.destinataire).toBe("0612345678");
    expect(fils.fils[0]?.langue).toBe("en");
  });

  it("expose les variables de rendu et signale les manquantes", () => {
    const variables = variablesAutomatisation(
      contexte({ lienGuide: undefined, lienAvis: undefined }),
    );
    expect(variables.guide).toBe("");
    expect(variables.avis).toBe("");
    expect(variables.nuits).toBe("5");
  });
});
