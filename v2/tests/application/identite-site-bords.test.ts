import { describe, expect, it } from "vitest";
import {
  EnregistrerIdentiteSite,
  LireIdentiteSite,
} from "@/application/use-cases/identite-site";
import type { ParametresSiteRepository } from "@/application/ports/parametres-site-repository";

class MemoireParametresSite implements ParametresSiteRepository {
  private readonly valeurs = new Map<string, string>();

  async lire(cle: string): Promise<string | null> {
    return this.valeurs.get(cle) ?? null;
  }

  async ecrire(cle: string, valeur: string): Promise<void> {
    this.valeurs.set(cle, valeur);
  }
}

class ParametresIllisibles implements ParametresSiteRepository {
  async lire(): Promise<string | null> {
    throw new Error("stockage indisponible");
  }
  async ecrire(): Promise<void> {
    throw new Error("stockage indisponible");
  }
}

const SAISIE = {
  nom: "Villa Test",
  logoUrl: "",
  emailContact: "",
  telephoneContact: "",
  adresseContact: "",
  accent: "",
};

describe("identité de marque — chemins défensifs", () => {
  it("retombe sur les valeurs par défaut quand le stockage échoue", async () => {
    const identite = await new LireIdentiteSite(
      new ParametresIllisibles(),
    ).executer();
    expect(identite.nom.length).toBeGreaterThan(1);
    expect(identite.logoUrl).toBeNull();
    expect(identite.emailContact).toBeNull();
  });

  it("retombe sur les valeurs par défaut quand rien n'est stocké", async () => {
    const identite = await new LireIdentiteSite(
      new MemoireParametresSite(),
    ).executer();
    expect(identite.logoUrl).toBeNull();
    expect(identite.accent).toBeNull();
    expect(identite.nom.length).toBeGreaterThan(1);
  });

  it("retombe sur les valeurs par défaut quand le contenu stocké est illisible", async () => {
    const repo = new MemoireParametresSite();
    await repo.ecrire("identite", "{ pas du json");
    const identite = await new LireIdentiteSite(repo).executer();
    expect(identite.emailContact).toBeNull();
    expect(identite.accent).toBeNull();
  });

  it("refuse un nom de marque avec chevrons et un téléphone invalide", async () => {
    const repo = new MemoireParametresSite();
    const enregistrer = new EnregistrerIdentiteSite(repo);
    await expect(
      enregistrer.executer({ ...SAISIE, nom: "<script>" }),
    ).rejects.toMatchObject({ code: "DESIGN_INVALIDE" });
    await expect(
      enregistrer.executer({ ...SAISIE, telephoneContact: "abc" }),
    ).rejects.toMatchObject({ code: "DESIGN_INVALIDE" });
  });

  it("refuse une adresse de contact trop longue", async () => {
    await expect(
      new EnregistrerIdentiteSite(new MemoireParametresSite()).executer({
        ...SAISIE,
        adresseContact: "x".repeat(201),
      }),
    ).rejects.toMatchObject({ code: "DESIGN_INVALIDE" });
  });

  it("accepte un nom vide et retombe sur la marque par défaut", async () => {
    const identite = await new EnregistrerIdentiteSite(
      new MemoireParametresSite(),
    ).executer({ ...SAISIE, nom: "   " });
    expect(identite.nom.length).toBeGreaterThan(1);
  });

  it("ignore les champs non textuels d'un contenu stocké", async () => {
    const repo = new MemoireParametresSite();
    await repo.ecrire(
      "identite",
      JSON.stringify({ nom: 42, logoUrl: 7, emailContact: null }),
    );
    const identite = await new LireIdentiteSite(repo).executer();
    expect(identite.logoUrl).toBeNull();
    expect(identite.emailContact).toBeNull();
  });

  it("ignore un nom trop long et une couleur mal formée", async () => {
    const repo = new MemoireParametresSite();
    await repo.ecrire(
      "identite",
      JSON.stringify({ nom: "x".repeat(61), accent: "vert" }),
    );
    const identite = await new LireIdentiteSite(repo).executer();
    expect(identite.accent).toBeNull();
    expect(identite.nom.length).toBeGreaterThan(1);
  });
});
