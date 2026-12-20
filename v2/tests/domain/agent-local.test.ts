/**
 * Agent local — domaine : jetons, expirations, lecture des résultats.
 *
 * Ce qui doit rester vrai :
 *  - un jeton n'est jamais stocké en clair, seule son empreinte SHA-256 ;
 *  - une commande expirée ou terminée n'est jamais réclamée ;
 *  - un résultat hors normes (SSID vide, clé trop courte) est rejeté entier.
 */
import { describe, expect, it } from "vitest";
import {
  BAIL_COMMANDE_MS,
  commandeReclamable,
  exigerPayloadHaCommander,
  exigerPayloadHaLire,
  formeJetonAgentValide,
  genererJetonAgent,
  hacherJetonAgent,
  lireResultatHaLire,
  lireResultatWifiInvite,
  lireResultatWifiPrincipal,
  PREFIXE_JETON_AGENT,
  statutTerminal,
  transportAgentValide,
  type CommandeLocale,
} from "@/domain/agent-local";

function commande(
  statut: CommandeLocale["statut"],
  verrouilleJusqua: string | null = null,
  expireLe = new Date(Date.now() + 60_000).toISOString(),
): Pick<CommandeLocale, "statut" | "verrouilleJusqua" | "expireLe"> {
  return { statut, verrouilleJusqua, expireLe };
}

describe("jeton d'agent", () => {
  it("génère un jeton préfixé et son empreinte, jamais identiques", () => {
    const premier = genererJetonAgent();
    const second = genererJetonAgent();
    expect(premier.jeton.startsWith(PREFIXE_JETON_AGENT)).toBe(true);
    expect(premier.hash).toHaveLength(64);
    expect(premier.hash).toBe(hacherJetonAgent(premier.jeton));
    expect(premier.jeton).not.toContain(premier.hash);
    expect(premier.jeton).not.toBe(second.jeton);
    expect(premier.prefixe.length).toBeLessThan(premier.jeton.length);
  });

  it("refuse une forme de jeton qui n'est pas la nôtre", () => {
    expect(formeJetonAgentValide("lcd_abc")).toBe(false);
    expect(formeJetonAgentValide(`lcd_agent_${"a".repeat(40)}`)).toBe(true);
    expect(formeJetonAgentValide(`lcd_agent_${"a".repeat(400)}`)).toBe(false);
  });

  it("n'accepte que les deux transports prévus", () => {
    expect(transportAgentValide("https")).toBe(true);
    expect(transportAgentValide("wireguard")).toBe(true);
    expect(transportAgentValide("ftp")).toBe(false);
  });
});

describe("réclamation d'une commande", () => {
  it("réclame une commande en attente non expirée", () => {
    expect(commandeReclamable(commande("en_attente"))).toBe(true);
  });

  it("ne réclame pas une commande en attente expirée", () => {
    expect(
      commandeReclamable(
        commande("en_attente", null, new Date(Date.now() - 1_000).toISOString()),
      ),
    ).toBe(false);
  });

  it("reprend un bail expiré, jamais un bail vivant", () => {
    const maintenant = new Date();
    const bailVivant = new Date(maintenant.getTime() + BAIL_COMMANDE_MS).toISOString();
    const bailMort = new Date(maintenant.getTime() - 1_000).toISOString();
    expect(commandeReclamable(commande("en_cours", bailVivant), maintenant)).toBe(
      false,
    );
    expect(commandeReclamable(commande("en_cours", bailMort), maintenant)).toBe(
      true,
    );
  });

  it("ne réclame jamais une commande terminale", () => {
    for (const statut of ["reussie", "echec", "expiree"] as const) {
      expect(commandeReclamable(commande(statut))).toBe(false);
      expect(statutTerminal(statut)).toBe(true);
    }
  });
});

describe("lecture des résultats Wi-Fi", () => {
  it("accepte une rotation complète et normalise la date", () => {
    const resultat = lireResultatWifiInvite({
      statut: "rotation",
      cle: "Abcdef234567",
      ssid: "LCD-Guest-log1",
      expireLe: "2026-12-02T10:00:00.000Z",
      externalId: "invite-1",
    });
    expect(resultat).toEqual({
      statut: "rotation",
      cle: "Abcdef234567",
      ssid: "LCD-Guest-log1",
      expireLe: "2026-12-02T10:00:00.000Z",
      externalId: "invite-1",
    });
  });

  it("rejette une rotation dont la clé ou le SSID est hors normes", () => {
    const base = {
      statut: "rotation",
      cle: "Abcdef234567",
      ssid: "LCD-Guest-log1",
      expireLe: "2026-12-02T10:00:00.000Z",
      externalId: "invite-1",
    };
    expect(lireResultatWifiInvite({ ...base, cle: "court" })).toBeNull();
    expect(lireResultatWifiInvite({ ...base, ssid: "" })).toBeNull();
    expect(lireResultatWifiInvite({ ...base, expireLe: "n'importe quoi" })).toBeNull();
    expect(lireResultatWifiInvite({ ...base, externalId: "" })).toBeNull();
    expect(lireResultatWifiInvite(null)).toBeNull();
  });

  it("accepte une clé conservée et un repli manuel", () => {
    expect(
      lireResultatWifiInvite({
        statut: "conservee",
        cle: "Abcdef234567",
        ssid: "LCD-Guest-log1",
        expireLe: null,
        externalId: "invite-1",
        motif: "encore_valable",
      }),
    ).toMatchObject({ statut: "conservee", motif: "encore_valable" });
    // Une clé historique hors normes n'est jamais réécrite ; elle reste
    // affichable, donc le résultat « conservée » ne la rejette pas.
    expect(
      lireResultatWifiInvite({
        statut: "conservee",
        cle: "abc",
        ssid: "Ancien",
        expireLe: null,
        externalId: null,
        motif: "box_indisponible",
      }),
    ).toMatchObject({ statut: "conservee", cle: "abc" });
    expect(
      lireResultatWifiInvite({
        statut: "repli_manuel",
        motif: "configuration_incomplete",
      }),
    ).toEqual({ statut: "repli_manuel", motif: "configuration_incomplete" });
    expect(
      lireResultatWifiInvite({ statut: "repli_manuel", motif: "autre" }),
    ).toBeNull();
  });

  it("refuse un SSID principal vide ou une clé trop courte", () => {
    expect(
      lireResultatWifiPrincipal({ ssid: "Maison", cle: "Abcdef234567" }),
    ).toEqual({ ssid: "Maison", cle: "Abcdef234567" });
    expect(lireResultatWifiPrincipal({ ssid: "", cle: "Abcdef234567" })).toBeNull();
    expect(lireResultatWifiPrincipal({ ssid: "Maison", cle: "court" })).toBeNull();
    expect(lireResultatWifiPrincipal("texte")).toBeNull();
  });
});

describe("charges utiles Home Assistant", () => {
  it("normalise et déduplique les cibles d'une lecture", () => {
    expect(
      exigerPayloadHaLire({ boxId: "box-sud", entites: ["hall", "hall", "clim"] }),
    ).toEqual({ boxId: "box-sud", entites: ["hall", "clim"] });
  });

  it("refuse une lecture sans box ou sans cible exploitable", () => {
    expect(() => exigerPayloadHaLire({ entites: ["hall"] })).toThrow();
    expect(() => exigerPayloadHaLire({ boxId: "box", entites: [] })).toThrow();
    expect(() =>
      exigerPayloadHaLire({ boxId: "box", entites: ["", 3] }),
    ).toThrow();
  });

  it("refuse une commande HA incomplète", () => {
    expect(() =>
      exigerPayloadHaCommander({ boxId: "box", domaine: "script" }),
    ).toThrow();
    expect(
      exigerPayloadHaCommander({
        boxId: "box",
        domaine: "script",
        service: "unlock_garde",
        cible: "hall",
        confirme: true,
      }),
    ).toMatchObject({ confirme: true });
  });

  it("lit les états rendus et rejette une forme arbitraire", () => {
    expect(lireResultatHaLire({ etats: { hall: "on" } })).toEqual({
      hall: "on",
    });
    expect(lireResultatHaLire({ etats: "on" })).toBeNull();
    expect(lireResultatHaLire(null)).toBeNull();
  });
});
