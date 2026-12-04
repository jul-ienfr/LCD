/**
 * Tests du use case Wi-Fi invité : rotation, conservation d'une clé valable,
 * repli manuel si la box est absente ou en panne, et ordre sûr des opérations
 * (création avant révocation).
 */
import { describe, expect, it } from "vitest";
import type {
  CleInvite,
  WifiInvitePort,
} from "@/application/ports/wifi-invite";
import { OPERATEURS_WIFI } from "@/application/ports/wifi-invite";
import { GererWifiInvite } from "@/application/use-cases/gerer-wifi-invite";
import { ErreurMetier } from "@/domain/erreurs";

describe("port Wi-Fi invité", () => {
  it("déclare les opérateurs supportés", () => {
    expect(OPERATEURS_WIFI).toEqual(["free", "orange", "sfr", "bouygues"]);
  });
});

class BoxFactice implements WifiInvitePort {
  readonly nom = "Factice";
  appels: string[] = [];
  disponible = true;
  cree: CleInvite = {
    externalId: "ext-2",
    cle: "NouvelleCle123",
    ssid: "LCD-Guest-log1",
    expireLe: "2026-12-10T12:00:00.000Z",
  };
  echecCreation = false;
  echecRevocation = false;

  async estDisponible() {
    this.appels.push("disponible");
    return this.disponible;
  }

  async creerCle(input: { dureeHeures: number; libelle: string }) {
    this.appels.push(`creer:${input.dureeHeures}:${input.libelle}`);
    if (this.echecCreation) {
      throw new ErreurMetier("WIFI_BOX_INDISPONIBLE", "panne simulée");
    }
    return this.cree;
  }

  async revoquerCle(input: { externalId: string }) {
    this.appels.push(`revoquer:${input.externalId}`);
    if (this.echecRevocation) {
      throw new ErreurMetier("WIFI_BOX_INDISPONIBLE", "panne simulée");
    }
  }
}

const ENTRÉE = {
  logementId: "log1",
  depart: "2026-12-05",
  ssidActuel: "LCD-Guest-log1",
  cleActuelle: "AncienneCle123",
};

describe("GererWifiInvite : rotation", () => {
  it("crée une clé, puis révoque l'ancienne (création d'abord)", async () => {
    const box = new BoxFactice();
    const resultat = await new GererWifiInvite(box).executer({
      ...ENTRÉE,
      externalIdActuel: "ext-1",
      libelle: "Résa Test",
      dureeHeures: 72,
    });
    expect(resultat).toMatchObject({
      statut: "rotation",
      cle: "NouvelleCle123",
      ssid: "LCD-Guest-log1",
      externalId: "ext-2",
      ref: "wifi:log1:2026-12-05",
    });
    expect(box.appels).toEqual([
      "disponible",
      "creer:72:Résa Test",
      "revoquer:ext-1",
    ]);
  });

  it("utilise un libellé par défaut", async () => {
    const box = new BoxFactice();
    await new GererWifiInvite(box).executer({ ...ENTRÉE, dureeHeures: 24 });
    expect(box.appels[1]).toBe("creer:24:LCD log1");
  });

  it("calcule la durée depuis le départ quand elle n'est pas fournie", async () => {
    const box = new BoxFactice();
    await new GererWifiInvite(box).executer({ ...ENTRÉE });
    expect(box.appels[1]).toMatch(/^creer:\d+:LCD log1$/u);
  });

  it("ne révoque pas s'il n'y a pas d'identifiant externe", async () => {
    const box = new BoxFactice();
    await new GererWifiInvite(box).executer({ ...ENTRÉE, dureeHeures: 24 });
    expect(box.appels).toEqual(["disponible", "creer:24:LCD log1"]);
  });

  it("reste en rotation même si la révocation échoue", async () => {
    const box = new BoxFactice();
    box.echecRevocation = true;
    const resultat = await new GererWifiInvite(box).executer({
      ...ENTRÉE,
      externalIdActuel: "ext-1",
      dureeHeures: 24,
    });
    expect(resultat.statut).toBe("rotation");
  });

  it("calcule l'expiration et reprend le SSID du logement si la box les omet", async () => {
    const box = new BoxFactice();
    box.cree = { ...box.cree, ssid: "", expireLe: null };
    const avant = Date.now();
    const resultat = await new GererWifiInvite(box).executer({
      ...ENTRÉE,
      dureeHeures: 2,
    });
    expect(resultat.statut).toBe("rotation");
    if (resultat.statut !== "rotation") throw new Error("rotation attendue");
    expect(resultat.ssid).toBe("LCD-Guest-log1");
    const expiration = Date.parse(resultat.expireLe);
    expect(expiration).toBeGreaterThanOrEqual(avant + 2 * 3_600_000 - 1_000);
    expect(expiration).toBeLessThanOrEqual(Date.now() + 2 * 3_600_000 + 1_000);
  });

  it("tolère un SSID absent partout", async () => {
    const box = new BoxFactice();
    box.cree = { ...box.cree, ssid: "" };
    const resultat = await new GererWifiInvite(box).executer({
      logementId: "log1",
      depart: "2026-12-05",
      dureeHeures: 1,
    });
    expect(resultat.statut).toBe("rotation");
    if (resultat.statut !== "rotation") throw new Error("rotation attendue");
    expect(resultat.ssid).toBe("");
  });

  it("refuse une durée explicite invalide", async () => {
    const box = new BoxFactice();
    await expect(
      new GererWifiInvite(box).executer({ ...ENTRÉE, dureeHeures: 0 }),
    ).rejects.toThrow(ErreurMetier);
    await expect(
      new GererWifiInvite(box).executer({ ...ENTRÉE, dureeHeures: Number.NaN }),
    ).rejects.toThrow(/Durée invalide/u);
  });
});

describe("GererWifiInvite : conservation et repli", () => {
  it("conserve une clé encore valable sans appeler la box", async () => {
    const box = new BoxFactice();
    const futur = new Date(Date.now() + 86_400_000).toISOString();
    const resultat = await new GererWifiInvite(box).executer({
      ...ENTRÉE,
      expireActuelle: futur,
      externalIdActuel: "ext-1",
    });
    expect(resultat).toMatchObject({
      statut: "conservee",
      motif: "encore_valable",
      cle: "AncienneCle123",
      externalId: "ext-1",
    });
    expect(box.appels).toEqual([]);
  });

  it("conserve la clé si aucune box n'est configurée", async () => {
    const resultat = await new GererWifiInvite(null).executer(ENTRÉE);
    expect(resultat).toMatchObject({
      statut: "conservee",
      motif: "box_indisponible",
    });
  });

  it("replie en manuel si aucune box ni clé existante", async () => {
    const resultat = await new GererWifiInvite(null).executer({
      logementId: "log1",
      depart: "2026-12-05",
    });
    expect(resultat).toEqual({
      statut: "repli_manuel",
      motif: "configuration_incomplete",
      ref: "wifi:log1:2026-12-05",
    });
  });

  it("conserve la clé si la box est indisponible", async () => {
    const box = new BoxFactice();
    box.disponible = false;
    const resultat = await new GererWifiInvite(box).executer(ENTRÉE);
    expect(resultat).toMatchObject({
      statut: "conservee",
      motif: "box_indisponible",
    });
    expect(box.appels).toEqual(["disponible"]);
  });

  it("conserve la clé si la création échoue", async () => {
    const box = new BoxFactice();
    box.echecCreation = true;
    const resultat = await new GererWifiInvite(box).executer({
      ...ENTRÉE,
      externalIdActuel: "ext-1",
      dureeHeures: 24,
    });
    expect(resultat).toMatchObject({
      statut: "conservee",
      motif: "box_indisponible",
    });
    expect(box.appels).toEqual(["disponible", "creer:24:LCD log1"]);
  });

  it("replie en manuel si la création échoue sans clé existante", async () => {
    const box = new BoxFactice();
    box.echecCreation = true;
    const resultat = await new GererWifiInvite(box).executer({
      logementId: "log1",
      depart: "2026-12-05",
      dureeHeures: 24,
    });
    expect(resultat.statut).toBe("repli_manuel");
  });
});
