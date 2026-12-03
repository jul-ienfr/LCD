import { describe, expect, it } from "vitest";
import type {
  EnregistrerPhraseData,
  MettreAJourPhraseData,
  PhrasesRepository,
} from "@/application/ports/phrases-repository";
import { EnregistrerPhrase } from "@/application/use-cases/phrase";
import type { Phrase } from "@/domain/phrase";

/**
 * Dépôt pilotable : `trouverParId` / `trouverParRef` renvoient une phrase,
 * mais `mettreAJour` peut être forcé à renvoyer `null` (course avec une
 * suppression concurrente).
 */
class DepotPilotable implements PhrasesRepository {
  constructor(
    private readonly existante: Phrase | null,
    private readonly maj: Phrase | null,
  ) {}

  async enregistrer(data: EnregistrerPhraseData): Promise<Phrase> {
    return { id: "cree", ...data, createdAt: new Date(), updatedAt: new Date() };
  }
  async mettreAJour(
    _tenantId: string,
    _id: string,
    _data: MettreAJourPhraseData,
  ): Promise<Phrase | null> {
    return this.maj;
  }
  async trouverParRef(tenantId: string, ref: string): Promise<Phrase | null> {
    return this.existante && this.existante.ref === ref ? this.existante : null;
  }
  async trouverParId(tenantId: string, id: string): Promise<Phrase | null> {
    return this.existante && this.existante.id === id ? this.existante : null;
  }
  async listerParLogement(): Promise<Phrase[]> {
    return [];
  }
  async supprimer(): Promise<void> {}
}

function phrase(): Phrase {
  const maintenant = new Date();
  return {
    id: "phrase-1",
    tenantId: "t1",
    logementId: "l1",
    ref: "phrase-1000",
    categorie: "arrivee",
    titre: "Arrivée",
    contenu: "Bonjour",
    createdAt: maintenant,
    updatedAt: maintenant,
  };
}

const base = {
  tenantId: "t1",
  logementId: "l1",
  ref: "phrase-1000",
  categorie: "arrivee",
  titre: "Arrivée",
  contenu: "Bonjour",
};

describe("EnregistrerPhrase — bords", () => {
  it("refuse une référence invalide à la création", async () => {
    const cas = new EnregistrerPhrase(new DepotPilotable(null, null));
    await expect(cas.executer({ ...base, ref: "x" })).rejects.toMatchObject({
      code: "PHRASE_INVALIDE",
    });
  });

  it("refuse un identifiant inconnu", async () => {
    const cas = new EnregistrerPhrase(new DepotPilotable(null, null));
    await expect(
      cas.executer({ ...base, id: "inconnu" }),
    ).rejects.toMatchObject({ code: "PHRASE_INVALIDE" });
  });

  it("signale l'échec de mise à jour par identifiant", async () => {
    const cas = new EnregistrerPhrase(new DepotPilotable(phrase(), null));
    await expect(
      cas.executer({ ...base, id: "phrase-1" }),
    ).rejects.toMatchObject({ code: "PHRASE_INVALIDE" });
  });

  it("retombe sur la phrase existante si la mise à jour par référence échoue", async () => {
    const existante = phrase();
    const cas = new EnregistrerPhrase(new DepotPilotable(existante, null));
    const resultat = await cas.executer(base);
    expect(resultat).toBe(existante);
  });
});
