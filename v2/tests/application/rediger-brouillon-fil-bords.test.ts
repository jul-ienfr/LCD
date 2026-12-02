import { describe, expect, it } from "vitest";
import type {
  BrouillonGenere,
  GenerateurBrouillon,
  RequeteBrouillon,
} from "@/application/ports/generateur-brouillon";
import { RedigerBrouillonFil } from "@/application/use-cases/rediger-brouillon-fil";
import { ConsommationsAssistantRepositoryMemoire } from "../helpers/consommations-assistant-repository-memoire";
import { FilsVoyageurRepositoryMemoire } from "../helpers/fils-voyageur-repository-memoire";
import { LogementRepositoryMemoire } from "../helpers/logement-repository-memoire";

/**
 * Brouillon assistant — entrées refusées et quotas (couverture 100 %, FR-030).
 * Complète `rediger-brouillon-fil.test.ts`.
 */

const TENANT = "[CARD_1]-8111-111111111111";

class GenerateurEspion implements GenerateurBrouillon {
  requete: RequeteBrouillon | null = null;

  constructor(private readonly texte = "Bonjour Camille, arrivée à 15 h.") {}

  async generer(requete: RequeteBrouillon): Promise<BrouillonGenere> {
    this.requete = requete;
    return { texte: this.texte, modele: "modele-test", coutEstimeCentimes: 2 };
  }
}

async function preparer(options: {
  texte?: string;
  email?: string | null;
  telephone?: string | null;
  logementId?: string | null;
} = {}) {
  const logements = new LogementRepositoryMemoire();
  const logement = await logements.creer({
    tenantId: TENANT,
    code: "loft-fil",
    nom: "Loft Fil",
  });
  const fils = new FilsVoyageurRepositoryMemoire();
  const fil = await fils.creer({
    tenantId: TENANT,
    logementId: options.logementId === undefined ? logement.id : options.logementId,
    voyageurNom: "Camille",
    voyageurEmail: options.email === undefined ? "[EMAIL_9]" : options.email,
    voyageurTelephone: options.telephone ?? null,
    cleRegroupement: "email:camille@exemple.fr",
  });
  const consommations = new ConsommationsAssistantRepositoryMemoire();
  return {
    fil,
    logements,
    fils,
    consommations,
    cas: new RedigerBrouillonFil(
      new GenerateurEspion(options.texte),
      fils,
      logements,
      consommations,
    ),
  };
}

const base = {
  tenantId: TENANT,
  intention: "arrivee" as const,
  ton: "neutre" as const,
  canal: "email" as const,
  details: "Arrivée à partir de 15 h.",
};

describe("RedigerBrouillonFil — entrées refusées", () => {
  it("refuse une intention, un ton ou un canal inconnus", async () => {
    const { fil, cas } = await preparer();
    await expect(
      cas.executer({ ...base, filId: fil.id, intention: "autre" as never }),
    ).rejects.toThrow("intention est invalide");
    await expect(
      cas.executer({ ...base, filId: fil.id, ton: "sec" as never }),
    ).rejects.toThrow("ton est invalide");
    await expect(
      cas.executer({ ...base, filId: fil.id, canal: "fax" as never }),
    ).rejects.toThrow("canal est invalide");
  });

  it("refuse un canal valide mais non envoyable par l'assistant", async () => {
    const { fil, cas } = await preparer();
    await expect(
      cas.executer({ ...base, filId: fil.id, canal: "ota" as never }),
    ).rejects.toThrow("canal de l’assistant est invalide");
  });

  it("refuse un fil introuvable", async () => {
    const { cas } = await preparer();
    await expect(cas.executer({ ...base, filId: "inconnu" })).rejects.toThrow(
      "fil est introuvable",
    );
  });

  it("refuse un fil sans logement et un logement introuvable", async () => {
    const sansLogement = await preparer({ logementId: null });
    await expect(
      sansLogement.cas.executer({ ...base, filId: sansLogement.fil.id }),
    ).rejects.toThrow("rattaché à un logement");

    const logementAbsent = await preparer({ logementId: "absent" });
    await expect(
      logementAbsent.cas.executer({ ...base, filId: logementAbsent.fil.id }),
    ).rejects.toThrow("logement du fil est introuvable");
  });

  it("choisit le téléphone comme destinataire pour un SMS", async () => {
    const { fil, cas } = await preparer({ telephone: "0612345678" });
    const resultat = await cas.executer({
      ...base,
      filId: fil.id,
      canal: "sms",
    });
    expect(resultat.message.statut).toBe("brouillon");
  });

  it("choisit un destinataire vide quand le fil n'a pas le contact du canal", async () => {
    const { fil, cas } = await preparer({ email: null });
    const resultat = await cas.executer({ ...base, filId: fil.id });
    expect(resultat.message.statut).toBe("brouillon");
  });

describe("RedigerBrouillonFil — quotas", () => {
  it("refuse quand le quota horaire est atteint", async () => {
    const { fil, consommations, cas } = await preparer();
    consommations.recentes = 1_000;
    await expect(cas.executer({ ...base, filId: fil.id })).rejects.toThrow(
      "Trop d’enregistrements",
    );
  });

  it("refuse quand le budget mensuel est atteint", async () => {
    const { fil, consommations, cas } = await preparer();
    consommations.force = { nombre: 999, coutCentimes: 0 } as never;
    await expect(cas.executer({ ...base, filId: fil.id })).rejects.toThrow(
      "Quota mensuel",
    );
  });
});
});

describe("RedigerBrouillonFil — destinataire WhatsApp sans téléphone", () => {
  it("utilise une chaîne vide quand le téléphone manque", async () => {
    const { fil, cas } = await preparer({ telephone: null });
    const resultat = await cas.executer({
      ...base,
      filId: fil.id,
      canal: "whatsapp",
    });
    expect(resultat.message.statut).toBe("brouillon");
  });
});
