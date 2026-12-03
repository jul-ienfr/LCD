import { describe, expect, it } from "vitest";
import { RelancerFacturesEchues } from "@/application/use-cases/relancer-factures-echues";
import { CreerFacture } from "@/application/use-cases/creer-facture";
import { EmailSenderMemoire } from "../helpers/email-sender-memoire";
import { FactureRepositoryMemoire } from "../helpers/facture-repository-memoire";
import { PaiementRepositoryMemoire } from "../helpers/paiement-repository-memoire";
import { RelanceFactureRepositoryMemoire } from "../helpers/relance-facture-repository-memoire";
import { TenantRepositoryMemoire } from "../helpers/tenant-repository-memoire";

/**
 * Relance des factures échues — cas limites (couverture 100 %, FR-030) : la
 * libération de la réservation tolère elle-même un échec, l'échec d'envoi est
 * tout de même compté.
 */

const tenantId = "11111111-1111-4111-8111-111111111111";
const logementId = "22222222-aaaa-4bbb-8ccc-2222-4222-8222-222222222222";
const jour = "2026-12-01";

async function contexte() {
  const factures = new FactureRepositoryMemoire();
  const paiements = new PaiementRepositoryMemoire();
  const relances = new RelanceFactureRepositoryMemoire();
  const tenants = new TenantRepositoryMemoire();
  tenants.ajouter({
    id: tenantId,
    slug: "lcd",
    nom: "LCD Parc",
    nature: "nom_propre",
    regime: "micro_bic_non_classe",
    tva: "non",
    siren: null,
    adresse: null,
    mentionsLegales: null,
    statut: "actif",
    ventesSuspendues: false,
    ventesSuspenduesMotif: null,
    ventesSuspenduesLe: null,
    lectureSeule: false,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  const email = new EmailSenderMemoire();

  const facture = await new CreerFacture(factures).executer({
    tenantId,
    logementId,
    numero: "FAC-BORDS-1",
    clientNom: "Client Bords",
    clientEmail: "contact@example.com",
    dateEmission: "2026-11-01",
    echeance: "2026-11-20",
    tvaCentimes: 0,
    taxeSejourCentimes: 0,
    lignes: [
      { designation: "Séjour", quantite: 1, prixUnitaireCentimes: 10_000 },
    ],
  });
  await factures.changerStatut(tenantId, facture.id, "emise");

  return { factures, paiements, relances, tenants, email, facture };
}

describe("RelancerFacturesEchues — cas limites", () => {
  it("compte l'échec même si la libération de la réservation lève", async () => {
    const { factures, paiements, relances, tenants, email } = await contexte();
    email.envoyer = async () => {
      throw new Error("SMTP indisponible");
    };
    relances.liberer = async () => {
      throw new Error("base indisponible");
    };

    const resultat = await new RelancerFacturesEchues(
      factures,
      paiements,
      relances,
      tenants,
      email,
    ).executer({ tenantId, jour, baseUrl: "https://lcd.test" });

    expect(resultat.echecs).toBe(1);
    expect(resultat.envoyees).toBe(0);
  });
});
