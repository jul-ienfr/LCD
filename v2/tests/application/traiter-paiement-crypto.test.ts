import { describe, expect, it } from "vitest";
import { CreerFacture } from "@/application/use-cases/creer-facture";
import { TraiterPaiementCrypto } from "@/application/use-cases/traiter-paiement-crypto";
import type { EvenementCrypto } from "@/application/ports/paiement-crypto";
import { EcheancesPaiementRepositoryMemoire } from "../helpers/echeances-paiement-repository-memoire";
import { FactureRepositoryMemoire } from "../helpers/facture-repository-memoire";
import { PaiementRepositoryMemoire } from "../helpers/paiement-repository-memoire";

const tenantId = "11111111-1111-4111-8111-111111111111";

function evenement(partiel: Partial<EvenementCrypto> = {}): EvenementCrypto {
  return {
    factureId: "inv-123",
    statut: "confirme",
    actif: "BTC",
    reseau: "bitcoin",
    montantCrypto: "0.001",
    tauxEur: "30000",
    dateTaux: "2026-12-10",
    sourceTaux: "btcpay",
    txid: "tx-abc",
    adresse: "bc1qtest",
    confirmations: 2,
    fraisReseauCentimes: 120,
    montantEurCentimes: 3_000,
    metadata: { tenant_id: tenantId, echeance_id: "echeance-1" },
    ...partiel,
  };
}

function echeancePayee() {
  const echeances = new EcheancesPaiementRepositoryMemoire();
  echeances.rows.push({
    id: "echeance-1",
    tenantId,
    reservationId: "reservation-1",
    type: "acompte",
    montantCentimes: 3_000,
    exigibleLe: "2026-12-01",
    statut: "a_payer",
    paiementId: null,
  });
  return echeances;
}

describe("TraiterPaiementCrypto", () => {
  it("ignore un événement non confirmé", async () => {
    const cas = new TraiterPaiementCrypto(
      new PaiementRepositoryMemoire(),
      new FactureRepositoryMemoire(),
    );
    await expect(
      cas.executer(evenement({ statut: "en_attente" })),
    ).resolves.toEqual({ ignore: true });
  });

  it("refuse un webhook sans tenant ou sans cible", async () => {
    const cas = new TraiterPaiementCrypto(
      new PaiementRepositoryMemoire(),
      new FactureRepositoryMemoire(),
    );
    await expect(
      cas.executer(evenement({ metadata: {} })),
    ).rejects.toThrow(/tenant_id/);
    await expect(
      cas.executer(evenement({ metadata: { tenant_id: tenantId } })),
    ).rejects.toThrow(/facture_id ni echeance_id/);
  });

  it("refuse une échéance si l'échéancier n'est pas fourni ou est inconnu", async () => {
    const cas = new TraiterPaiementCrypto(
      new PaiementRepositoryMemoire(),
      new FactureRepositoryMemoire(),
    );
    await expect(cas.executer(evenement())).rejects.toThrow(/Échéancier/);

    const avecEcheances = new TraiterPaiementCrypto(
      new PaiementRepositoryMemoire(),
      new FactureRepositoryMemoire(),
      new EcheancesPaiementRepositoryMemoire(),
    );
    await expect(avecEcheances.executer(evenement())).rejects.toThrow(
      /Échéance BTCPay inconnue/,
    );
  });

  it("enregistre le paiement d'une échéance et la marque payée", async () => {
    const paiements = new PaiementRepositoryMemoire();
    const echeances = echeancePayee();
    const cas = new TraiterPaiementCrypto(
      paiements,
      new FactureRepositoryMemoire(),
      echeances,
    );

    const resultat = await cas.executer(evenement());

    expect(resultat.ignore).toBe(false);
    if (resultat.ignore) return;
    expect(resultat.cree).toBe(true);
    expect(resultat.paiement.mode).toBe("crypto");
    expect(resultat.paiement.fournisseur).toBe("btcpay");
    expect(resultat.paiement.crypto?.txid).toBe("tx-abc");
    expect(echeances.rows[0]?.statut).toBe("paye");
    expect(echeances.rows[0]?.paiementId).toBe(resultat.paiement.id);
  });

  it("rejoue sans doublon et ne remarque pas une échéance déjà payée", async () => {
    const paiements = new PaiementRepositoryMemoire();
    const echeances = echeancePayee();
    const cas = new TraiterPaiementCrypto(
      paiements,
      new FactureRepositoryMemoire(),
      echeances,
    );
    const premier = await cas.executer(evenement());
    if (premier.ignore) throw new Error("paiement attendu");
    const second = await cas.executer(evenement());
    if (second.ignore) throw new Error("paiement attendu");

    expect(second.cree).toBe(false);
    expect(second.paiement.id).toBe(premier.paiement.id);
  });

  it("enregistre une facture via le chemin commun", async () => {
    const factures = new FactureRepositoryMemoire();
    const facture = await new CreerFacture(factures).executer({
      tenantId,
      logementId: "22222222-2222-4222-8222-222222222222",
      numero: "FAC-CRYPTO-1",
      clientNom: "Client Crypto",
      dateEmission: "2026-12-01",
      tvaCentimes: 0,
      taxeSejourCentimes: 0,
      lignes: [{ designation: "Séjour", quantite: 1, prixUnitaireCentimes: 3_000 }],
    });
    await factures.changerStatut(tenantId, facture.id, "emise");

    const cas = new TraiterPaiementCrypto(
      new PaiementRepositoryMemoire(),
      factures,
    );
    const resultat = await cas.executer(
      evenement({
        metadata: { tenant_id: tenantId, facture_id: facture.id },
      }),
    );

    expect(resultat.ignore).toBe(false);
    if (resultat.ignore) return;
    expect(resultat.paiement.factureId).toBe(facture.id);
    expect(resultat.facture?.statut).toBe("payee");
    expect(resultat.resteCentimes).toBe(0);
  });

  it("laisse remonter une facture inconnue", async () => {
    const cas = new TraiterPaiementCrypto(
      new PaiementRepositoryMemoire(),
      new FactureRepositoryMemoire(),
    );
    await expect(
      cas.executer(
        evenement({
          metadata: { tenant_id: tenantId, facture_id: "inconnue" },
        }),
      ),
    ).rejects.toThrow(/Facture introuvable/);
  });
});
