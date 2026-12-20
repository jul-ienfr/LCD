import { describe, expect, it } from "vitest";
import {
  FENETRE_SERVICE_MS,
  fenetreServiceOuverte,
  heuresFenetreRestantes,
  lireNotificationsWhatsApp,
  normaliserNumeroCanal,
  statutMessageDepuisMeta,
  texteLibreAutorise,
} from "@/domain/message-canal";

const MAINTENANT = new Date("2026-12-06T12:00:00Z");

function payload(value: Record<string, unknown>, phoneNumberId = "PHONE_1") {
  return {
    object: "whatsapp_business_account",
    entry: [{ id: "WABA", changes: [{ field: "messages", value: { metadata: { phone_number_id: phoneNumberId }, ...value } }] }],
  };
}

describe("normalisation du numéro WhatsApp", () => {
  it("ajoute le + et retire les séparateurs", () => {
    expect(normaliserNumeroCanal("33612345678")).toBe("+33612345678");
    expect(normaliserNumeroCanal("+33 6 12 34 56 78")).toBe("+33612345678");
    expect(normaliserNumeroCanal("0033612345678")).toBeNull();
  });

  it("refuse un numéro invalide ou absent", () => {
    expect(normaliserNumeroCanal("123")).toBeNull();
    expect(normaliserNumeroCanal("")).toBeNull();
    expect(normaliserNumeroCanal(null)).toBeNull();
    expect(normaliserNumeroCanal("06 12 34 56 78")).toBeNull();
  });
});

describe("fenêtre de service WhatsApp", () => {
  const dernier = new Date(MAINTENANT.getTime() - 60 * 60 * 1000);

  it("reste ouverte moins de 24 h après le dernier entrant", () => {
    expect(fenetreServiceOuverte(dernier, MAINTENANT)).toBe(true);
    expect(texteLibreAutorise("whatsapp", dernier, MAINTENANT)).toBe(true);
  });

  it("se ferme à 24 h, sans jamais accepter un entrant futur", () => {
    const justeAvant = new Date(MAINTENANT.getTime() - FENETRE_SERVICE_MS + 1);
    const pile = new Date(MAINTENANT.getTime() - FENETRE_SERVICE_MS);
    const futur = new Date(MAINTENANT.getTime() + 1000);
    expect(fenetreServiceOuverte(justeAvant, MAINTENANT)).toBe(true);
    expect(fenetreServiceOuverte(pile, MAINTENANT)).toBe(false);
    expect(fenetreServiceOuverte(futur, MAINTENANT)).toBe(false);
    expect(fenetreServiceOuverte(null, MAINTENANT)).toBe(false);
  });

  it("compte les heures restantes et laisse les autres canaux libres", () => {
    expect(heuresFenetreRestantes(dernier, MAINTENANT)).toBe(23);
    expect(heuresFenetreRestantes(null, MAINTENANT)).toBe(0);
    expect(texteLibreAutorise("email", null, MAINTENANT)).toBe(true);
    expect(texteLibreAutorise("sms", null, MAINTENANT)).toBe(true);
  });
});

describe("lecture des notifications Meta", () => {
  it("extrait un message texte avec contact et horodatage", () => {
    const evenements = lireNotificationsWhatsApp(
      payload({
        contacts: [{ wa_id: "33612345678", profile: { name: "Camille" } }],
        messages: [
          {
            from: "33612345678",
            id: "wamid.1",
            timestamp: String(Math.floor(MAINTENANT.getTime() / 1000)),
            type: "text",
            text: { body: "  Bonjour  " },
          },
        ],
      }),
    );
    expect(evenements).toHaveLength(1);
    const message = evenements[0];
    expect(message?.genre).toBe("message");
    if (message?.genre !== "message") return;
    expect(message.phoneNumberId).toBe("PHONE_1");
    expect(message.externalId).toBe("wamid.1");
    expect(message.telephone).toBe("+33612345678");
    expect(message.nom).toBe("Camille");
    expect(message.contenu).toBe("Bonjour");
    expect(message.media).toBeNull();
    expect(message.recuLe.toISOString()).toBe(MAINTENANT.toISOString());
  });

  it("décrit un média par son type et sa légende", () => {
    const message = lireNotificationsWhatsApp(
      payload({
        messages: [
          {
            from: "33612345678",
            id: "wamid.2",
            timestamp: "1796551200",
            type: "image",
            image: { id: "MEDIA_1", mime_type: "image/jpeg", caption: "La clé" },
          },
        ],
      }),
    )[0];
    if (message?.genre !== "message") throw new Error("message attendu");
    expect(message.contenu).toBe("[image] La clé");
    expect(message.media).toEqual({
      type: "image",
      id: "MEDIA_1",
      mimeType: "image/jpeg",
      legende: "La clé",
    });
  });

  it("extrait les statuts de livraison", () => {
    const statut = lireNotificationsWhatsApp(
      payload({
        statuses: [
          {
            id: "wamid.3",
            status: "delivered",
            timestamp: "1796551200",
            recipient_id: "33612345678",
          },
        ],
      }),
    )[0];
    if (statut?.genre !== "statut") throw new Error("statut attendu");
    expect(statut.statut).toBe("livre");
    expect(statut.destinataire).toBe("+33612345678");
    expect(statutMessageDepuisMeta(statut.statut)).toBe("livre");
    expect(statutMessageDepuisMeta("echec")).toBe("echec");
    expect(statutMessageDepuisMeta("lu")).toBe("lu");
    expect(statutMessageDepuisMeta("envoye")).toBe("envoye");
  });

  it("ignore un format inconnu sans inventer de message", () => {
    expect(lireNotificationsWhatsApp(null)).toEqual([]);
    expect(lireNotificationsWhatsApp({ object: "page" })).toEqual([]);
    expect(lireNotificationsWhatsApp(payload({ messages: [] }))).toEqual([]);
    expect(
      lireNotificationsWhatsApp(
        payload({
          messages: [{ from: "abc", id: "", timestamp: "0", type: "text" }],
        }),
      ),
    ).toEqual([]);
    expect(
      lireNotificationsWhatsApp(
        payload({
          messages: [
            {
              from: "33612345678",
              id: "wamid.4",
              timestamp: "1796551200",
              type: "location",
            },
          ],
        }),
      ),
    ).toEqual([]);
  });
});

describe("charges WhatsApp partielles", () => {
  const base = (value: Record<string, unknown>) => ({
    object: "whatsapp_business_account",
    entry: [{ changes: [{ value }] }],
  });

  it("ignore les structures incomplètes", () => {
    expect(lireNotificationsWhatsApp({ object: "whatsapp_business_account", entry: "x" })).toEqual([]);
    expect(lireNotificationsWhatsApp({ object: "whatsapp_business_account", entry: [{ changes: "x" }] })).toEqual([]);
    expect(lireNotificationsWhatsApp({ object: "whatsapp_business_account", entry: [{ changes: [{}] }] })).toEqual([]);
    expect(lireNotificationsWhatsApp(base({ messages: [] }))).toEqual([]);
  });

  it("ignore un média inconnu ou sans identifiant", () => {
    const inconnu = base({
      metadata: { phone_number_id: "PHONE_1" },
      messages: [
        { from: "33612345678", id: "wamid.10", timestamp: "1796551200", type: "reaction", reaction: { emoji: "x" } },
      ],
    });
    expect(lireNotificationsWhatsApp(inconnu)).toEqual([]);

    const sansId = base({
      metadata: { phone_number_id: "PHONE_1" },
      messages: [
        { from: "33612345678", id: "wamid.11", timestamp: "1796551200", type: "image", image: { caption: "x" } },
      ],
    });
    expect(lireNotificationsWhatsApp(sansId)).toEqual([]);
  });

  it("lit les réponses de bouton et interactives", () => {
    const bouton = lireNotificationsWhatsApp(
      base({
        metadata: { phone_number_id: "PHONE_1" },
        messages: [
          { from: "33612345678", id: "wamid.12", timestamp: "1796551200", type: "button", button: { text: " Oui " } },
        ],
      }),
    )[0];
    if (bouton?.genre !== "message") throw new Error("message attendu");
    expect(bouton.contenu).toBe("Oui");

    const interactif = lireNotificationsWhatsApp(
      base({
        metadata: { phone_number_id: "PHONE_1" },
        messages: [
          { from: "33612345678", id: "wamid.13", timestamp: "1796551200", type: "interactive", interactive: { button_reply: { title: "Non" } } },
        ],
      }),
    )[0];
    if (interactif?.genre !== "message") throw new Error("message attendu");
    expect(interactif.contenu).toBe("Non");
  });

  it("ignore les statuts incomplets ou inconnus", () => {
    const statuts = base({
      metadata: { phone_number_id: "PHONE_1" },
      statuses: [
        { id: "", status: "delivered", timestamp: "1796551200" },
        { id: "wamid.14", status: "inconnu", timestamp: "1796551200" },
        { id: "wamid.15", status: "delivered" },
      ],
    });
    expect(lireNotificationsWhatsApp(statuts)).toEqual([]);
  });
});

describe("charges WhatsApp — champs optionnels", () => {
  const payload = (value: Record<string, unknown>) => ({
    object: "whatsapp_business_account",
    entry: [{ changes: [{ value: { metadata: { phone_number_id: "PHONE_1" }, ...value } }] }],
  });

  it("accepte un horodatage numérique et ignore un horodatage hors limites", () => {
    const numerique = lireNotificationsWhatsApp(
      payload({
        messages: [{ from: "33612345678", id: "wamid.20", timestamp: 1796551200, type: "text", text: { body: "Bonjour" } }],
      }),
    );
    expect(numerique).toHaveLength(1);

    const horsLimites = lireNotificationsWhatsApp(
      payload({
        messages: [{ from: "33612345678", id: "wamid.21", timestamp: "999999999999999999", type: "text", text: { body: "Bonjour" } }],
      }),
    );
    expect(horsLimites).toEqual([]);
  });

  it("décrit un média sans type MIME ni légende", () => {
    const evenement = lireNotificationsWhatsApp(
      payload({
        messages: [{ from: "33612345678", id: "wamid.22", timestamp: "1796551200", type: "image", image: { id: "MEDIA_1" } }],
      }),
    )[0];
    if (evenement?.genre !== "message") throw new Error("message attendu");
    expect(evenement.contenu).toBe("[image]");
    expect(evenement.media).toMatchObject({ id: "MEDIA_1", mimeType: null, legende: null });
  });

  it("ignore un contact sans nom et un message sans identifiant, type ou corps", () => {
    const sansNom = lireNotificationsWhatsApp(
      payload({
        contacts: [{ wa_id: "33612345678", profile: {} }],
        messages: [{ from: "33612345678", id: "wamid.23", timestamp: "1796551200", type: "text", text: { body: "Bonjour" } }],
      }),
    )[0];
    if (sansNom?.genre !== "message") throw new Error("message attendu");
    expect(sansNom.nom).toBeNull();

    expect(
      lireNotificationsWhatsApp(
        payload({ messages: [{ from: "33612345678", timestamp: "1796551200", type: "text", text: { body: "x" } }] }),
      ),
    ).toEqual([]);
    expect(
      lireNotificationsWhatsApp(
        payload({ messages: [{ from: "33612345678", id: "wamid.24", timestamp: "1796551200" }] }),
      ),
    ).toEqual([]);
    expect(
      lireNotificationsWhatsApp(
        payload({ messages: [{ from: "33612345678", id: "wamid.25", timestamp: "1796551200", type: "text" }] }),
      ),
    ).toEqual([]);
  });

  it("ignore un bouton sans texte", () => {
    expect(
      lireNotificationsWhatsApp(
        payload({ messages: [{ from: "33612345678", id: "wamid.26", timestamp: "1796551200", type: "button", button: {} }] }),
      ),
    ).toEqual([]);
  });

  it("ignore un statut sans identifiant ou sans type", () => {
    expect(
      lireNotificationsWhatsApp(
        payload({ statuses: [{ id: 42, status: "delivered", timestamp: "1796551200" }] }),
      ),
    ).toEqual([]);
    expect(
      lireNotificationsWhatsApp(
        payload({ statuses: [{ id: "wamid.27", timestamp: "1796551200" }] }),
      ),
    ).toEqual([]);
  });
});
