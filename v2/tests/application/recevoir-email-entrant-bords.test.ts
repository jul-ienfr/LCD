import { describe, expect, it } from "vitest";
import type { StockageFichiers } from "@/application/ports/stockage";
import { RecevoirEmailEntrant } from "@/application/use-cases/recevoir-email-entrant";
import type { EmailEntrant } from "@/domain/email-entrant";
import { FilsVoyageurRepositoryMemoire } from "../helpers/fils-voyageur-repository-memoire";
import { courriel, TENANT } from "../helpers/identifiants-bords";

const contact = courriel("camille");

function stockageMemoire(): StockageFichiers {
  return {
    async put() {},
    async get() {
      return new Uint8Array();
    },
    async signedUrl(cle) {
      return `https://stockage.test/${cle}`;
    },
    async delete() {},
  };
}

function email(extra: Partial<EmailEntrant> = {}): EmailEntrant {
  return {
    messageId: "<msg-bords-1@exemple.fr>",
    inReplyTo: null,
    de: contact,
    vers: courriel("sejour"),
    sujet: "Re: Question arrivée",
    texte: "Bonjour, arrivée vers 18 h.",
    date: new Date("2026-11-10T08:00:00.000Z"),
    piecesJointes: [],
    ...extra,
  };
}

async function preparer() {
  const fils = new FilsVoyageurRepositoryMemoire();
  const fil = await fils.creer({
    tenantId: TENANT,
    logementId: "logement-1",
    voyageurNom: "Camille",
    voyageurEmail: contact,
    cleRegroupement: `email:${contact}`,
  });
  return { fils, fil };
}

describe("RecevoirEmailEntrant — bords", () => {
  it("retombe sur le sujet quand le texte est vide", async () => {
    const { fils } = await preparer();
    const resultat = await new RecevoirEmailEntrant(fils).executer(
      TENANT,
      email({ texte: "" }),
    );
    expect(resultat.type).toBe("recu");
    if (resultat.type !== "recu") return;
    expect(resultat.message.contenu).toBe("Re: Question arrivée");
  });

  it("ignore les pièces jointes quand aucun stockage n'est configuré", async () => {
    const { fils } = await preparer();
    const resultat = await new RecevoirEmailEntrant(fils).executer(
      TENANT,
      email({
        messageId: "<msg-bords-2@exemple.fr>",
        piecesJointes: [
          {
            nomFichier: "arrivee.pdf",
            typeMime: "application/pdf",
            octets: new Uint8Array([1, 2, 3]),
          },
        ],
      }),
    );
    expect(resultat.type).toBe("recu");
    expect(fils.piecesJointes).toHaveLength(0);
  });

  it("ne perd pas le message quand une pièce jointe est refusée", async () => {
    const { fils } = await preparer();
    const resultat = await new RecevoirEmailEntrant(
      fils,
      stockageMemoire(),
    ).executer(
      TENANT,
      email({
        messageId: "<msg-bords-3@exemple.fr>",
        piecesJointes: [
          {
            nomFichier: "notes.docx",
            typeMime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            octets: new Uint8Array([1, 2, 3]),
          },
        ],
      }),
    );
    expect(resultat.type).toBe("recu");
    expect(fils.messages).toHaveLength(1);
    expect(fils.piecesJointes).toHaveLength(0);
  });

  it("propage une erreur de stockage non métier", async () => {
    const { fils } = await preparer();
    const stockage: StockageFichiers = {
      async put() {
        throw new Error("stockage indisponible");
      },
      async get() {
        return new Uint8Array();
      },
      async signedUrl(cle) {
        return `https://stockage.test/${cle}`;
      },
      async delete() {},
    };

    await expect(
      new RecevoirEmailEntrant(fils, stockage).executer(
        TENANT,
        email({
          messageId: "<msg-bords-4@exemple.fr>",
          piecesJointes: [
            {
              nomFichier: "arrivee.pdf",
              typeMime: "application/pdf",
              octets: new Uint8Array([1, 2, 3]),
            },
          ],
        }),
      ),
    ).rejects.toThrow("stockage indisponible");
  });
});
