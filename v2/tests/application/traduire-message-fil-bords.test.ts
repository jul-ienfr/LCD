import { describe, expect, it } from "vitest";
import type {
  DemandeTraduction,
  Traducteur,
  Traduction,
} from "@/application/ports/traducteur";
import { TraduireMessageFil } from "@/application/use-cases/traduire-message-fil";
import { TRADUCTION_CARACTERES_MAX } from "@/domain/traduction";
import { FilsVoyageurRepositoryMemoire } from "../helpers/fils-voyageur-repository-memoire";

/**
 * Traduction dans un fil — entrées refusées (couverture 100 %, FR-030).
 */

const TENANT = "[CARD_1]-8111-111111111111";
const LOGEMENT = "22222222-[PHONE_1]-222222222222";

class TraducteurEspion implements Traducteur {
  demandes: DemandeTraduction[] = [];

  async traduire(demande: DemandeTraduction): Promise<Traduction> {
    this.demandes.push(demande);
    return { texte: `[${demande.vers}] ${demande.texte}`, modele: "modele-test" };
  }
}

async function preparer() {
  const fils = new FilsVoyageurRepositoryMemoire();
  const fil = await fils.creer({
    tenantId: TENANT,
    logementId: LOGEMENT,
    voyageurNom: "Camille",
    voyageurEmail: "[EMAIL_9]",
    langue: "en",
    cleRegroupement: "email:camille@exemple.fr",
  });
  const message = await fils.creerMessage({
    tenantId: TENANT,
    filId: fil.id,
    ref: "IN-1",
    canal: "email",
    sens: "entrant",
    contenu: "What time can we arrive?",
    statut: "recu",
  });
  return { fils, fil, message, cas: new TraduireMessageFil(fils, new TraducteurEspion()) };
}

describe("TraduireMessageFil — message", () => {
  it("refuse une langue cible invalide", async () => {
    const { fil, message, cas } = await preparer();
    await expect(
      cas.executerMessage({
        tenantId: TENANT,
        filId: fil.id,
        messageId: message.id,
        vers: "xx",
      }),
    ).rejects.toThrow("langue cible est invalide");
  });

  it("refuse un fil introuvable", async () => {
    const { message, cas } = await preparer();
    await expect(
      cas.executerMessage({
        tenantId: TENANT,
        filId: "inconnu",
        messageId: message.id,
        vers: "fr",
      }),
    ).rejects.toThrow("fil est introuvable");
  });

  it("refuse un message d'un autre fil", async () => {
    const { fils, fil, cas } = await preparer();
    const autre = await fils.creer({
      tenantId: TENANT,
      logementId: LOGEMENT,
      voyageurNom: "Autre",
      voyageurEmail: "autre@exemple.fr",
      cleRegroupement: "email:autre@exemple.fr",
    });
    const messageAutre = await fils.creerMessage({
      tenantId: TENANT,
      filId: autre.id,
      ref: "IN-2",
      canal: "email",
      sens: "entrant",
      contenu: "Bonjour",
      statut: "recu",
    });
    await expect(
      cas.executerMessage({
        tenantId: TENANT,
        filId: fil.id,
        messageId: messageAutre.id,
        vers: "fr",
      }),
    ).rejects.toThrow("message est introuvable dans ce fil");
  });

  it("traduit un message entrant (langue source du fil)", async () => {
    const { fil, message, cas } = await preparer();
    const resultat = await cas.executerMessage({
      tenantId: TENANT,
      filId: fil.id,
      messageId: message.id,
      vers: "fr",
    });
    expect(resultat.langueSource).toBe("en");
    expect(resultat.langueCible).toBe("fr");
  });
});

describe("TraduireMessageFil — brouillon", () => {
  it("refuse une langue source invalide et un texte vide", async () => {
    const { fil, cas } = await preparer();
    await expect(
      cas.executerBrouillon({ tenantId: TENANT, filId: fil.id, texte: "Bonjour", de: "xx" }),
    ).rejects.toThrow("langue source est invalide");
    await expect(
      cas.executerBrouillon({ tenantId: TENANT, filId: fil.id, texte: "   ", de: "fr" }),
    ).rejects.toThrow("texte est vide");
  });

  it("refuse un texte trop long", async () => {
    const { fil, cas } = await preparer();
    await expect(
      cas.executerBrouillon({
        tenantId: TENANT,
        filId: fil.id,
        texte: "x".repeat(TRADUCTION_CARACTERES_MAX + 1),
        de: "fr",
      }),
    ).rejects.toThrow("limité");
  });

  it("refuse un fil introuvable", async () => {
    const { cas } = await preparer();
    await expect(
      cas.executerBrouillon({ tenantId: TENANT, filId: "inconnu", texte: "Bonjour", de: "fr" }),
    ).rejects.toThrow("fil est introuvable");
  });

  it("refuse une langue cible explicite invalide", async () => {
    const { fil, cas } = await preparer();
    await expect(
      cas.executerBrouillon({
        tenantId: TENANT,
        filId: fil.id,
        texte: "Bonjour",
        de: "fr",
        vers: "xx",
      }),
    ).rejects.toThrow("langue cible est invalide");
  });

  it("refuse une traduction vers la langue source", async () => {
    const { fil, cas } = await preparer();
    await expect(
      cas.executerBrouillon({
        tenantId: TENANT,
        filId: fil.id,
        texte: "Bonjour",
        de: "en",
        vers: "en",
      }),
    ).rejects.toThrow("déjà dans la langue demandée");
  });

  it("déduit la langue cible du fil quand elle n'est pas précisée", async () => {
    const { fil, cas } = await preparer();
    const resultat = await cas.executerBrouillon({
      tenantId: TENANT,
      filId: fil.id,
      texte: "Bonjour Camille",
      de: "fr",
    });
    expect(resultat.langueCible).toBe("en");
  });
});