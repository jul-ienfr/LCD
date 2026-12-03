import { describe, expect, it } from "vitest";
import type { StockageFichiers } from "@/application/ports/stockage";
import {
  AjouterPieceJointe,
  nomFichierPropre,
} from "@/application/use-cases/ajouter-piece-jointe";
import { OuvrirFil } from "@/application/use-cases/ouvrir-fil";
import { ErreurMetier } from "@/domain/erreurs";
import { FilsVoyageurRepositoryMemoire } from "../helpers/fils-voyageur-repository-memoire";
import { courriel, LOGEMENT, TENANT } from "../helpers/identifiants-bords";

function stockageMemoire(): StockageFichiers & { cles: string[] } {
  const cles: string[] = [];
  return {
    cles,
    async put(cle) {
      cles.push(cle);
    },
    async get() {
      return new Uint8Array();
    },
    async signedUrl(cle) {
      return `/api/fichier/${cle}`;
    },
    async delete(cle) {
      const index = cles.indexOf(cle);
      if (index >= 0) cles.splice(index, 1);
    },
  };
}

async function preparer() {
  const depot = new FilsVoyageurRepositoryMemoire();
  const { fil } = await new OuvrirFil(depot).executer({
    tenantId: TENANT,
    logementId: LOGEMENT,
    voyageurNom: "Camille Test",
    voyageurEmail: courriel("camille"),
  });
  const message = await depot.creerMessage({
    tenantId: TENANT,
    filId: fil.id,
    ref: "MSG-PJ-9001",
    canal: "email",
    sens: "sortant",
    contenu: "Bonjour Camille, voici le plan d'accès.",
  });
  return { depot, message, stockage: stockageMemoire() };
}

describe("ajouter une pièce jointe — bords", () => {
  it("refuse un nom de fichier fait uniquement de points", () => {
    expect(() => nomFichierPropre("...")).toThrowError(ErreurMetier);
  });

  it("supprime le fichier orphelin quand la ligne en base échoue", async () => {
    const { depot, message, stockage } = await preparer();
    const depotEnPanne = {
      ...depot,
      trouverMessageParId: depot.trouverMessageParId.bind(depot),
      creerPieceJointe: async () => {
        throw new Error("écriture impossible");
      },
    } as unknown as FilsVoyageurRepositoryMemoire;

    await expect(
      new AjouterPieceJointe(depotEnPanne, stockage).executer({
        tenantId: TENANT,
        messageId: message.id,
        nomFichier: "plan.pdf",
        contentType: "application/pdf",
        octets: new Uint8Array([1, 2, 3]),
      }),
    ).rejects.toThrow("écriture impossible");
    expect(stockage.cles).toHaveLength(0);
  });

  it("ignore l'échec du nettoyage quand la suppression échoue aussi", async () => {
    const { depot, message } = await preparer();
    const stockage: StockageFichiers = {
      async put() {},
      async get() {
        return new Uint8Array();
      },
      async signedUrl(cle) {
        return `/api/fichier/${cle}`;
      },
      async delete() {
        throw new Error("suppression impossible");
      },
    };
    const depotEnPanne = {
      ...depot,
      trouverMessageParId: depot.trouverMessageParId.bind(depot),
      creerPieceJointe: async () => {
        throw new Error("écriture impossible");
      },
    } as unknown as FilsVoyageurRepositoryMemoire;

    await expect(
      new AjouterPieceJointe(depotEnPanne, stockage).executer({
        tenantId: TENANT,
        messageId: message.id,
        nomFichier: "plan.pdf",
        contentType: "application/pdf",
        octets: new Uint8Array([1, 2, 3]),
      }),
    ).rejects.toThrow("écriture impossible");
  });
});
