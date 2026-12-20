import { describe, expect, it } from "vitest";
import { RecevoirMessageCanal } from "@/application/use-cases/recevoir-message-canal";
import type {
  CreerMessageCanalData,
  MessagesCanalRepositoryPort,
} from "@/application/ports/messages-canal-repository";
import type {
  CreerFilData,
  FilsVoyageurRepository,
  MettreAJourFilData,
  MessageFil,
} from "@/application/ports/fils-voyageur-repository";
import type { FilVoyageur } from "@/domain/fil-voyageur";
import type {
  MessageCanalEntrant,
  MessageCanalStocke,
} from "@/domain/message-canal";

const RECU = new Date("2026-12-06T10:00:00Z");

function fil(data: Partial<FilVoyageur> = {}): FilVoyageur {
  return {
    id: "fil-1",
    tenantId: "t1",
    logementId: null,
    reservationId: null,
    voyageurNom: "Camille",
    voyageurEmail: null,
    voyageurTelephone: "+33612345678",
    langue: "fr",
    cleRegroupement: "tel:+33612345678",
    consentements: { email: true, sms: false, whatsapp: false },
    statut: "ouvert",
    assigneA: null,
    dernierMessageAt: null,
    createdAt: RECU,
    updatedAt: RECU,
    ...data,
  };
}

class FilsMemoire {
  courant: FilVoyageur | null = null;
  messages: MessageFil[] = [];
  async trouverParContact() {
    return this.courant;
  }
  async creer(data: CreerFilData) {
    this.courant = fil({
      logementId: data.logementId ?? null,
      voyageurNom: data.voyageurNom,
      voyageurTelephone: data.voyageurTelephone ?? null,
      cleRegroupement: data.cleRegroupement,
      consentements:
        data.consentements ?? { email: true, sms: false, whatsapp: false },
    });
    return this.courant;
  }
  async mettreAJour(_t: string, _id: string, data: MettreAJourFilData) {
    if (!this.courant) throw new Error("fil absent");
    this.courant = { ...this.courant, ...data };
    return this.courant;
  }
  async trouverMessageParExternalId() {
    return this.messages[0] ?? null;
  }
  async mettreAJourMessage(_t: string, id: string, data: { statut?: string }) {
    const message = this.messages.find((m) => m.id === id);
    if (!message) return null;
    if (data.statut) message.statut = data.statut;
    return message;
  }
}

class CanalMemoire implements MessagesCanalRepositoryPort {
  messages: MessageCanalStocke[] = [];
  async creer(data: CreerMessageCanalData): Promise<MessageCanalStocke> {
    const stocke: MessageCanalStocke = {
      id: `canal-${this.messages.length + 1}`,
      tenantId: data.tenantId,
      filId: data.filId,
      canal: data.canal,
      sens: data.sens,
      externalId: data.externalId ?? null,
      expediteur: data.expediteur ?? null,
      destinataire: data.destinataire ?? null,
      contenu: data.contenu,
      mediaId: data.mediaId ?? null,
      mediaType: data.mediaType ?? null,
      mediaMime: data.mediaMime ?? null,
      statut: data.statut ?? "recu",
      recuLe: data.recuLe ?? RECU,
      luAt: data.luAt ?? null,
      createdAt: data.recuLe ?? RECU,
    };
    this.messages.push(stocke);
    return stocke;
  }
  async trouverParExternalId(_t: string, _c: string, externalId: string) {
    return this.messages.find((m) => m.externalId === externalId) ?? null;
  }
  async listerParFil() {
    return this.messages;
  }
  async dernierEntrantLe() {
    return null;
  }
  async marquerLus() {
    return 0;
  }
  async mettreAJourStatut(_t: string, externalId: string, statut: string) {
    const message = this.messages.find((m) => m.externalId === externalId);
    if (!message) return null;
    message.statut = statut;
    return message;
  }
}

function entrant(
  data: Partial<MessageCanalEntrant> = {},
): MessageCanalEntrant {
  return {
    genre: "message",
    phoneNumberId: "PHONE_1",
    externalId: "wamid.1",
    telephone: "+33612345678",
    nom: "Camille",
    contenu: "Bonjour, la clé est où ?",
    media: null,
    recuLe: RECU,
    ...data,
  };
}

function monter() {
  const fils = new FilsMemoire();
  const canal = new CanalMemoire();
  const reception = new RecevoirMessageCanal(
    fils as unknown as FilsVoyageurRepository,
    canal,
  );
  return { fils, canal, reception };
}

describe("réception d'un message WhatsApp (US5)", () => {
  it("crée un fil inconnu et son premier message entrant", async () => {
    const { fils, canal, reception } = monter();
    const resultat = await reception.recevoirWhatsApp({
      tenantId: "t1",
      message: entrant(),
    });
    expect(resultat.deja).toBe(false);
    expect(canal.messages).toHaveLength(1);
    expect(canal.messages[0]?.sens).toBe("entrant");
    expect(canal.messages[0]?.contenu).toBe("Bonjour, la clé est où ?");
    expect(fils.courant?.voyageurTelephone).toBe("+33612345678");
    expect(fils.courant?.dernierMessageAt).toEqual(RECU);
    // Un message entrant vaut consentement WhatsApp.
    expect(fils.courant?.consentements.whatsapp).toBe(true);
  });

  it("rejoue sans doublon le même external_id Meta", async () => {
    const { canal, reception } = monter();
    await reception.recevoirWhatsApp({ tenantId: "t1", message: entrant() });
    const second = await reception.recevoirWhatsApp({
      tenantId: "t1",
      message: entrant(),
    });
    expect(second.deja).toBe(true);
    expect(canal.messages).toHaveLength(1);
  });

  it("complète le fil existant trouvé par téléphone", async () => {
    const { fils, canal, reception } = monter();
    fils.courant = fil({ logementId: "log-1" });
    const resultat = await reception.recevoirWhatsApp({
      tenantId: "t1",
      message: entrant({ externalId: "wamid.2" }),
    });
    expect(resultat.filId).toBe("fil-1");
    expect(canal.messages).toHaveLength(1);
    expect(fils.courant?.logementId).toBe("log-1");
  });

  it("coupe le consentement WhatsApp sur un STOP explicite", async () => {
    const { fils, reception } = monter();
    await reception.recevoirWhatsApp({
      tenantId: "t1",
      message: entrant({ contenu: "STOP" }),
    });
    expect(fils.courant?.consentements.whatsapp).toBe(false);
  });

  it("applique un statut Meta à un message sortant connu", async () => {
    const { fils, canal, reception } = monter();
    fils.courant = fil();
    fils.messages.push({
      id: "m1",
      tenantId: "t1",
      filId: "fil-1",
      ref: "MSG-1",
      canal: "whatsapp",
      sens: "sortant",
      contenu: "Réponse",
      destinataire: "+33612345678",
      expediteur: null,
      externalId: "wamid.out",
      statut: "envoye",
      envoyeAt: RECU,
      luAt: RECU,
      createdAt: RECU,
    });
    const applique = await reception.traiterStatut({
      tenantId: "t1",
      statut: {
        genre: "statut",
        phoneNumberId: "PHONE_1",
        externalId: "wamid.out",
        statut: "lu",
        destinataire: "+33612345678",
        recuLe: RECU,
      },
    });
    expect(applique).toBe(true);
    expect(fils.messages[0]?.statut).toBe("lu");
    expect(canal.messages).toHaveLength(0);
  });

  it("ignore un statut dont le message est inconnu", async () => {
    const { reception } = monter();
    const applique = await reception.traiterStatut({
      tenantId: "t1",
      statut: {
        genre: "statut",
        phoneNumberId: "PHONE_1",
        externalId: "inconnu",
        statut: "livre",
        destinataire: null,
        recuLe: RECU,
      },
    });
    expect(applique).toBe(false);
  });

  it("utilise le numéro comme nom quand Meta n'en fournit pas", async () => {
    const { fils, reception } = monter();
    await reception.recevoirWhatsApp({
      tenantId: "t1",
      message: entrant({ nom: null, externalId: "wamid.sans-nom" }),
    });
    expect(fils.courant?.voyageurNom).toBe("+33612345678");
  });

  it("complète le téléphone d'un fil existant qui n'en a pas", async () => {
    const { fils, reception } = monter();
    fils.courant = fil({ voyageurTelephone: null });
    await reception.recevoirWhatsApp({
      tenantId: "t1",
      message: entrant({ externalId: "wamid.tel" }),
    });
    expect(fils.courant?.voyageurTelephone).toBe("+33612345678");
  });

  it("applique un statut à un message canal connu", async () => {
    const { canal, reception } = monter();
    await canal.creer({
      tenantId: "t1",
      filId: "fil-1",
      canal: "whatsapp",
      sens: "sortant",
      externalId: "wamid.canal",
      contenu: "Sortant",
    });
    const applique = await reception.traiterStatut({
      tenantId: "t1",
      statut: {
        genre: "statut",
        phoneNumberId: "PHONE_1",
        externalId: "wamid.canal",
        statut: "lu",
        destinataire: "+33612345678",
        recuLe: RECU,
      },
    });
    expect(applique).toBe(true);
    expect(canal.messages[0]?.statut).toBe("lu");
  });
});
