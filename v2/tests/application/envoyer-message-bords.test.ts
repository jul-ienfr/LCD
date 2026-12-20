import { beforeEach, describe, expect, it } from "vitest";
import { OuvrirFil } from "@/application/use-cases/ouvrir-fil";
import {
  destinataireDuCanal,
  EnvoyerMessageFil,
} from "@/application/use-cases/envoyer-message";
import type { MessagesCanalRepositoryPort } from "@/application/ports/messages-canal-repository";
import { FilsVoyageurRepositoryMemoire } from "../helpers/fils-voyageur-repository-memoire";

/**
 * Envoi de message — refus et canaux (couverture 100 %, FR-030).
 * Complète `messagerie-fil.test.ts` : références, canaux, contenu,
 * destinataires et brouillons incohérents.
 */

const TENANT = "[CARD_1]-8111-111111111111";
const LOGEMENT = "22222222-[PHONE_1]-222222222222";
const EMAIL = "camille@exemple.fr";
const TEL = "0612345678";

const TOUS_CANAUX = { email: true, sms: true, whatsapp: true };

function canalFaux() {
  const appels: unknown[] = [];
  return {
    appels,
    async envoyer(entree: unknown) {
      appels.push(entree);
      return { externalId: "ext-1", statut: "envoye" as const };
    },
  };
}

async function ouvrirFil(
  depot: FilsVoyageurRepositoryMemoire,
  options: { email?: string | null; telephone?: string | null; nom?: string } = {},
) {
  const { fil } = await new OuvrirFil(depot).executer({
    tenantId: TENANT,
    logementId: LOGEMENT,
    voyageurNom: options.nom ?? "Camille Test",
    voyageurEmail: options.email ?? undefined,
    voyageurTelephone: options.telephone ?? undefined,
  });
  await depot.mettreAJour(TENANT, fil.id, { consentements: TOUS_CANAUX });
  return fil;
}

describe("Envoi de message — contrôles d'entrée", () => {
  let depot: FilsVoyageurRepositoryMemoire;
  let canal: ReturnType<typeof canalFaux>;
  let envoyer: EnvoyerMessageFil;
  let filId: string;

  beforeEach(async () => {
    depot = new FilsVoyageurRepositoryMemoire();
    const fil = await ouvrirFil(depot, { email: EMAIL, telephone: TEL });
    filId = fil.id;
    canal = canalFaux();
    envoyer = new EnvoyerMessageFil(depot, canal);
  });

  const base = {
    tenantId: TENANT,
    ref: "MSG-0001",
    canal: "email",
    contenu: "Bonjour Camille, voici les informations d'arrivée.",
  };

  it("refuse une référence invalide et un canal inconnu", async () => {
    await expect(envoyer.executer({ ...base, filId, ref: "!!" })).rejects.toThrow(
      "référence est invalide",
    );
    await expect(
      envoyer.executer({ ...base, filId, canal: "fax" }),
    ).rejects.toThrow("Canal inconnu");
  });

  it("refuse un canal qui ne s'envoie pas depuis l'inbox", async () => {
    await expect(
      envoyer.executer({ ...base, filId, canal: "ota" }),
    ).rejects.toThrow("inbox");
  });

  it("refuse un contenu trop court ou trop long", async () => {
    await expect(
      envoyer.executer({ ...base, filId, contenu: "court" }),
    ).rejects.toThrow("10 à 4000");
    await expect(
      envoyer.executer({ ...base, filId, contenu: "x".repeat(4001) }),
    ).rejects.toThrow("10 à 4000");
  });

  it("refuse un fil introuvable", async () => {
    await expect(envoyer.executer({ ...base, filId: "inconnu" })).rejects.toThrow(
      "fil voyageur est introuvable",
    );
  });

  it("refuse un fil sans adresse e-mail puis sans téléphone", async () => {
    const sansEmail = new FilsVoyageurRepositoryMemoire();
    const filSansEmail = await ouvrirFil(sansEmail, {
      nom: "Sans Mail",
      telephone: TEL,
    });
    await expect(
      new EnvoyerMessageFil(sansEmail, canal).executer({
        ...base,
        filId: filSansEmail.id,
      }),
    ).rejects.toThrow("adresse email");

    const { fil: filSansTel } = await new OuvrirFil(depot).executer({
      tenantId: TENANT,
      logementId: LOGEMENT,
      voyageurNom: "Sans Tel",
      voyageurEmail: "voyageur@exemple.fr",
    });
    await depot.mettreAJour(TENANT, filSansTel.id, { consentements: TOUS_CANAUX });
    await expect(
      envoyer.executer({ ...base, filId: filSansTel.id, canal: "sms" }),
    ).rejects.toThrow("numéro de téléphone");
  });

  it("renvoie le message existant au rejeu de la même référence", async () => {
    const premier = await envoyer.executer({ ...base, filId });
    const second = await envoyer.executer({ ...base, filId });
    expect(second.dejaEnvoye).toBe(true);
    expect(second.message.id).toBe(premier.message.id);
    expect(canal.appels).toHaveLength(1);
  });

  it("envoie par SMS et WhatsApp vers le téléphone", async () => {
    for (const canalChoisi of ["sms", "whatsapp"] as const) {
      const resultat = await envoyer.executer({
        ...base,
        filId,
        canal: canalChoisi,
        ref: `MSG-${canalChoisi}`,
      });
      expect(resultat.dejaEnvoye).toBe(false);
    }
    expect(canal.appels).toHaveLength(2);
  });
});

describe("Envoi d'un brouillon — contrôles", () => {
  let depot: FilsVoyageurRepositoryMemoire;
  let canal: ReturnType<typeof canalFaux>;
  let envoyer: EnvoyerMessageFil;
  let filId: string;

  beforeEach(async () => {
    depot = new FilsVoyageurRepositoryMemoire();
    const fil = await ouvrirFil(depot, { email: EMAIL, telephone: TEL });
    filId = fil.id;
    canal = canalFaux();
    envoyer = new EnvoyerMessageFil(depot, canal);
  });

  it("refuse un brouillon introuvable ou d'un autre fil", async () => {
    await expect(
      envoyer.envoyerBrouillon({ tenantId: TENANT, filId, messageId: "inconnu" }),
    ).rejects.toThrow("Brouillon introuvable");

    const brouillon = await depot.creerMessage({
      tenantId: TENANT,
      filId,
      ref: "AUTO-1",
      canal: "email",
      sens: "sortant",
      contenu: "Bonjour Camille, votre séjour approche.",
      statut: "brouillon",
    });
    await expect(
      envoyer.envoyerBrouillon({
        tenantId: TENANT,
        filId: "autre",
        messageId: brouillon.id,
      }),
    ).rejects.toThrow("Brouillon introuvable");
  });

  it("renvoie tel quel un message déjà envoyé (pas un brouillon)", async () => {
    const brouillon = await depot.creerMessage({
      tenantId: TENANT,
      filId,
      ref: "AUTO-2",
      canal: "email",
      sens: "sortant",
      contenu: "Bonjour Camille, votre séjour approche.",
      statut: "brouillon",
    });
    await envoyer.envoyerBrouillon({
      tenantId: TENANT,
      filId,
      messageId: brouillon.id,
    });
    const rejeu = await envoyer.envoyerBrouillon({
      tenantId: TENANT,
      filId,
      messageId: brouillon.id,
    });
    expect(rejeu.dejaEnvoye).toBe(true);
    expect(canal.appels).toHaveLength(1);
  });

  it("refuse un brouillon sur un canal non envoyable depuis l'inbox", async () => {
    const brouillon = await depot.creerMessage({
      tenantId: TENANT,
      filId,
      ref: "AUTO-3",
      canal: "ota",
      sens: "sortant",
      contenu: "Bonjour Camille, votre séjour approche.",
      statut: "brouillon",
    });
    await expect(
      envoyer.envoyerBrouillon({
        tenantId: TENANT,
        filId,
        messageId: brouillon.id,
      }),
    ).rejects.toThrow("inbox");
  });

  it("refuse un brouillon sans destinataire ni e-mail dans le fil", async () => {
    const sansEmail = new FilsVoyageurRepositoryMemoire();
    const filSansEmail = await ouvrirFil(sansEmail, {
      nom: "Sans Mail",
      telephone: TEL,
    });
    const brouillon = await sansEmail.creerMessage({
      tenantId: TENANT,
      filId: filSansEmail.id,
      ref: "AUTO-4",
      canal: "email",
      sens: "sortant",
      contenu: "Bonjour, votre séjour approche.",
      statut: "brouillon",
    });
    await expect(
      new EnvoyerMessageFil(sansEmail, canal).envoyerBrouillon({
        tenantId: TENANT,
        filId: filSansEmail.id,
        messageId: brouillon.id,
      }),
    ).rejects.toThrow("adresse email");
  });

  it("refuse un brouillon SMS sans téléphone dans le fil", async () => {
    const { fil: filSansTel } = await new OuvrirFil(depot).executer({
      tenantId: TENANT,
      logementId: LOGEMENT,
      voyageurNom: "Sans Tel",
      voyageurEmail: "voyageur@exemple.fr",
    });
    await depot.mettreAJour(TENANT, filSansTel.id, { consentements: TOUS_CANAUX });
    const brouillon = await depot.creerMessage({
      tenantId: TENANT,
      filId: filSansTel.id,
      ref: "AUTO-5",
      canal: "sms",
      sens: "sortant",
      contenu: "Bonjour, votre séjour approche.",
      statut: "brouillon",
    });
    await expect(
      envoyer.envoyerBrouillon({
        tenantId: TENANT,
        filId: filSansTel.id,
        messageId: brouillon.id,
      }),
    ).rejects.toThrow("numéro de téléphone");
  });

  it("refuse un brouillon quand le fil a disparu", async () => {
    const brouillon = await depot.creerMessage({
      tenantId: TENANT,
      filId,
      ref: "AUTO-6",
      canal: "email",
      sens: "sortant",
      contenu: "Bonjour Camille, votre séjour approche.",
      statut: "brouillon",
    });
    const orphelin = new EnvoyerMessageFil(
      {
        ...depot,
        trouverParId: async () => null,
        trouverMessageParId: depot.trouverMessageParId.bind(depot),
      } as never,
      canal,
    );
    await expect(
      orphelin.envoyerBrouillon({
        tenantId: TENANT,
        filId,
        messageId: brouillon.id,
      }),
    ).rejects.toThrow("fil voyageur est introuvable");
  });
});

describe("destinataire selon le canal", () => {
  it("rend null pour un canal sans adresse (ota)", () => {
    const fil = {
      voyageurEmail: EMAIL,
      voyageurTelephone: TEL,
    } as never;
    expect(destinataireDuCanal(fil, "ota")).toBeNull();
    expect(destinataireDuCanal(fil, "email")).toBe(EMAIL);
    expect(destinataireDuCanal(fil, "sms")).toBe(TEL);
  });
});

describe("Envoi d'un brouillon — mise à jour impossible", () => {
  it("retombe sur le message d'origine si la mise à jour ne renvoie rien", async () => {
    const depot = new FilsVoyageurRepositoryMemoire();
    const fil = await ouvrirFil(depot, { email: EMAIL, telephone: TEL });
    const canal = canalFaux();
    const brouillon = await depot.creerMessage({
      tenantId: TENANT,
      filId: fil.id,
      ref: "AUTO-7",
      canal: "email",
      sens: "sortant",
      contenu: "Bonjour Camille, votre séjour approche.",
      statut: "brouillon",
    });
    const sansMaj = new EnvoyerMessageFil(
      {
        ...depot,
        trouverMessageParId: depot.trouverMessageParId.bind(depot),
        trouverParId: depot.trouverParId.bind(depot),
        mettreAJourMessage: async () => null,
        mettreAJour: depot.mettreAJour.bind(depot),
      } as never,
      canal,
    );
    const resultat = await sansMaj.envoyerBrouillon({
      tenantId: TENANT,
      filId: fil.id,
      messageId: brouillon.id,
    });
    expect(resultat.message.id).toBe(brouillon.id);
    expect(resultat.dejaEnvoye).toBe(false);
  });
});

describe("fenêtre WhatsApp de 24 h", () => {
  const MAINTENANT = new Date("2026-12-10T12:00:00Z");

  function depotCanal(dernier: Date | null) {
    return {
      async dernierEntrantLe() {
        return dernier;
      },
    } as unknown as MessagesCanalRepositoryPort;
  }

  async function preparer(dernier: Date | null) {
    const depot = new FilsVoyageurRepositoryMemoire();
    const fil = await ouvrirFil(depot, { email: EMAIL, telephone: TEL });
    const canal = canalFaux();
    return {
      fil,
      canal,
      envoyer: new EnvoyerMessageFil(
        depot,
        canal,
        depotCanal(dernier),
        () => MAINTENANT,
      ),
    };
  }

  it("accepte le texte libre dans la fenêtre", async () => {
    const { fil, canal, envoyer } = await preparer(
      new Date(MAINTENANT.getTime() - 60 * 60 * 1000),
    );
    await envoyer.executer({
      tenantId: TENANT,
      filId: fil.id,
      ref: "WA-1",
      canal: "whatsapp",
      contenu: "Bonjour Camille, la clé est dans la boîte.",
    });
    expect(canal.appels).toHaveLength(1);
  });

  it("refuse le texte libre hors fenêtre sans modèle", async () => {
    const { fil, envoyer } = await preparer(
      new Date(MAINTENANT.getTime() - 48 * 60 * 60 * 1000),
    );
    await expect(
      envoyer.executer({
        tenantId: TENANT,
        filId: fil.id,
        ref: "WA-2",
        canal: "whatsapp",
        contenu: "Bonjour Camille, la clé est dans la boîte.",
      }),
    ).rejects.toMatchObject({ code: "MODELE_REQUIS" });
  });

  it("accepte un modèle hors fenêtre", async () => {
    const { fil, canal, envoyer } = await preparer(
      new Date(MAINTENANT.getTime() - 48 * 60 * 60 * 1000),
    );
    await envoyer.executer({
      tenantId: TENANT,
      filId: fil.id,
      ref: "WA-3",
      canal: "whatsapp",
      contenu: "Bonjour Camille, la clé est dans la boîte.",
      modele: { nom: "reponse_hote", langue: "fr", parametres: ["Camille"] },
    });
    expect(canal.appels[0]).toEqual(
      expect.objectContaining({
        modele: { nom: "reponse_hote", langue: "fr", parametres: ["Camille"] },
      }),
    );
  });

  it("ne consulte pas la fenêtre pour les autres canaux", async () => {
    const { fil, canal, envoyer } = await preparer(null);
    await envoyer.executer({
      tenantId: TENANT,
      filId: fil.id,
      ref: "MAIL-1",
      canal: "email",
      contenu: "Bonjour Camille, voici les informations d'arrivée.",
    });
    expect(canal.appels).toHaveLength(1);
  });

  it("utilise l'horloge système quand elle n'est pas injectée", async () => {
    const depot = new FilsVoyageurRepositoryMemoire();
    const fil = await ouvrirFil(depot, { email: EMAIL, telephone: TEL });
    const canal = canalFaux();
    const envoyer = new EnvoyerMessageFil(
      depot,
      canal,
      depotCanal(new Date()),
    );
    await envoyer.executer({
      tenantId: TENANT,
      filId: fil.id,
      ref: "WA-4",
      canal: "whatsapp",
      contenu: "Bonjour Camille, la clé est dans la boîte.",
    });
    expect(canal.appels).toHaveLength(1);
  });
});
