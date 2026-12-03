import { describe, expect, it, vi } from "vitest";
import {
  EnvoyerReleve,
  type GenererPdfFn,
} from "@/application/use-cases/envoyer-releve";
import type {
  EnvoisRelevesRepository,
  EnvoiReleve,
  RelevesRepository,
} from "@/application/ports/releves-repository";
import type { EmailSender, EmailMessage } from "@/application/ports/email";
import type { StockageFichiers } from "@/application/ports/stockage";
import type { ReleveProprietaire } from "@/domain/releve-proprietaire";

/**
 * Envoi de relevé — cas limites (couverture 100 %, FR-030) : stockage et
 * email absents, et erreur non-`Error` côté email.
 */

const TENANT = "11111111-1111-4111-8111-111111111111";
const RELEVE_ID = "releve-1";
const PDF_BYTES = new Uint8Array([37, 80, 68, 70]);

const RELEVE: ReleveProprietaire = {
  id: RELEVE_ID,
  tenantId: TENANT,
  proprietaireId: "user-1",
  proprietaireNom: "Jean Dupont",
  moisDebut: "2026-03",
  moisFin: "2026-03",
  periode: "mensuel",
  lignes: [],
  totalCaCentimes: 0,
  totalCommissionCentimes: 0,
  totalChargesCentimes: 0,
  totalNetCentimes: 0,
  genereAt: "2026-04-01T08:00:00.000Z",
};

function releves(): RelevesRepository {
  return {
    enregistrer: vi.fn().mockResolvedValue({ id: RELEVE_ID, cree: true }),
    trouverParId: vi.fn().mockResolvedValue(RELEVE),
    trouverParPeriode: vi.fn().mockResolvedValue(null),
    listerParProprietaire: vi.fn().mockResolvedValue([]),
    listerParTenant: vi.fn().mockResolvedValue([]),
  };
}

function envois(existant: EnvoiReleve | null = null): EnvoisRelevesRepository {
  return {
    enregistrer: vi.fn().mockResolvedValue({ id: "envoi-1", cree: true }),
    listerParReleve: vi.fn().mockResolvedValue([]),
    trouverParRef: vi.fn().mockResolvedValue(existant),
    mettreAJourStatut: vi.fn().mockResolvedValue(undefined),
  };
}

const genererPdf: GenererPdfFn = async () => PDF_BYTES;

const INPUT = {
  tenantId: TENANT,
  releveId: RELEVE_ID,
  emailDestinataire: "contact@example.com",
  proprietaireNom: "Jean Dupont",
  cleStockage: `releves/${TENANT}/${RELEVE_ID}`,
};

describe("EnvoyerReleve — cas limites", () => {
  it("fonctionne sans stockage ni email configurés", async () => {
    const stockage: StockageFichiers | null = null;
    const email: EmailSender | null = null;
    const uc = new EnvoyerReleve(releves(), envois(), email, stockage, genererPdf);

    const resultat = await uc.executer(INPUT);

    expect(resultat.dejaEnvoye).toBe(false);
    expect(resultat.envoiId).toBe("envoi-1");
    expect(resultat.cleArchive).toBe(`${INPUT.cleStockage}.pdf`);
  });

  it("convertit une erreur email non-Error en message lisible", async () => {
    const email: EmailSender = {
      envoyer: vi.fn().mockRejectedValue("panne brute"),
    };
    const stocks = envois();
    const uc = new EnvoyerReleve(releves(), stocks, email, null, genererPdf);

    await expect(uc.executer(INPUT)).rejects.toThrow(
      "Envoi email échoué : panne brute",
    );
    expect(stocks.mettreAJourStatut).toHaveBeenCalledWith(
      TENANT,
      "envoi-1",
      "echec",
    );
  });
});
