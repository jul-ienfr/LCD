/**
 * Couverture du domaine agent local (module `agent-local.ts`).
 *
 * Ce fichier complète `agent-local.test.ts` sans le modifier : le module est
 * arrivé en parallèle de la spec 008 et ses branches défensives (jeton,
 * résultat Wi-Fi relu, charge utile) doivent être prouvées pour que le seuil
 * de couverture à 100 % reste tenable.
 */

import { describe, expect, it } from "vitest";

import {
  ATTENTE_COMMANDE_MS,
  BAIL_COMMANDE_MS,
  VALIDITE_COMMANDE_MS,
  commandeReclamable,
  exigerPayloadWifiInvite,
  formeJetonAgentValide,
  genererJetonAgent,
  hacherJetonAgent,
  lireResultatWifiInvite,
  lireResultatWifiPrincipal,
  nomAgentValide,
  statutCommandeValide,
  statutTerminal,
  transportAgentValide,
} from "@/domain/agent-local";
import { ErreurMetier } from "@/domain/erreurs";

describe("jeton d'agent", () => {
  it("accepte les deux transports et refuse le reste", () => {
    expect(transportAgentValide("https")).toBe(true);
    expect(transportAgentValide("wireguard")).toBe(true);
    expect(transportAgentValide("ssh")).toBe(false);
    expect(transportAgentValide("")).toBe(false);
  });

  it("génère un jeton préfixé, un préfixe court et un hash stable", () => {
    const jeton = genererJetonAgent();
    expect(jeton.jeton.startsWith("lcd_agent_")).toBe(true);
    expect(jeton.prefixe).toHaveLength("lcd_agent_".length + 8);
    expect(jeton.hash).toHaveLength(64);
    expect(hacherJetonAgent(jeton.jeton)).toBe(jeton.hash);
  });

  it("ne confond pas un jeton tronqué ou trop long avec un jeton valide", () => {
    const jeton = genererJetonAgent().jeton;
    expect(formeJetonAgentValide(jeton)).toBe(true);
    expect(formeJetonAgentValide("lcd_agent_court")).toBe(false);
    expect(formeJetonAgentValide("autre_")).toBe(false);
    expect(formeJetonAgentValide(`lcd_agent_${"a".repeat(191)}`)).toBe(false);
  });

  it("expose les délais documentés", () => {
    expect(BAIL_COMMANDE_MS).toBe(120_000);
    expect(VALIDITE_COMMANDE_MS).toBe(3_600_000);
    expect(ATTENTE_COMMANDE_MS).toBe(20_000);
  });
});

describe("statuts et réclamation", () => {
  it("valide les cinq statuts connus et refuse le reste", () => {
    expect(statutCommandeValide("en_attente")).toBe(true);
    expect(statutCommandeValide("en_cours")).toBe(true);
    expect(statutCommandeValide("reussie")).toBe(true);
    expect(statutCommandeValide("echec")).toBe(true);
    expect(statutCommandeValide("expiree")).toBe(true);
    expect(statutCommandeValide("inconnue")).toBe(false);
  });

  it("reconnaît les trois statuts terminaux", () => {
    expect(statutTerminal("reussie")).toBe(true);
    expect(statutTerminal("echec")).toBe(true);
    expect(statutTerminal("expiree")).toBe(true);
    expect(statutTerminal("en_attente")).toBe(false);
    expect(statutTerminal("en_cours")).toBe(false);
  });

  it("réclame une commande en attente non expirée", () => {
    const maintenant = new Date("2026-12-05T12:00:00Z");
    expect(
      commandeReclamable(
        {
          statut: "en_attente",
          verrouilleJusqua: null,
          expireLe: "2026-12-05T13:00:00Z",
        },
        maintenant,
      ),
    ).toBe(true);
    expect(
      commandeReclamable(
        {
          statut: "en_attente",
          verrouilleJusqua: null,
          expireLe: "2026-12-05T11:00:00Z",
        },
        maintenant,
      ),
    ).toBe(false);
  });

  it("reprend une commande en cours sans bail ou avec bail expiré", () => {
    const maintenant = new Date("2026-12-05T12:00:00Z");
    expect(
      commandeReclamable(
        { statut: "en_cours", verrouilleJusqua: null, expireLe: "2099-01-01" },
        maintenant,
      ),
    ).toBe(true);
    expect(
      commandeReclamable(
        {
          statut: "en_cours",
          verrouilleJusqua: "2026-12-05T11:59:00Z",
          expireLe: "2099-01-01",
        },
        maintenant,
      ),
    ).toBe(true);
    expect(
      commandeReclamable(
        {
          statut: "en_cours",
          verrouilleJusqua: "2026-12-05T12:01:00Z",
          expireLe: "2099-01-01",
        },
        maintenant,
      ),
    ).toBe(false);
  });

  it("ne réclame jamais une commande terminale", () => {
    expect(
      commandeReclamable({
        statut: "reussie",
        verrouilleJusqua: null,
        expireLe: "2099-01-01",
      }),
    ).toBe(false);
  });

  it("borne le nom d'agent", () => {
    expect(nomAgentValide("Box salon")).toBe(true);
    expect(nomAgentValide("   ")).toBe(false);
    expect(nomAgentValide("a".repeat(80))).toBe(true);
    expect(nomAgentValide("a".repeat(81))).toBe(false);
  });
});

describe("lecture des résultats Wi-Fi", () => {
  const rotationValide = {
    statut: "rotation",
    cle: "motdepasse-123",
    ssid: "LCD-5G",
    expireLe: "2026-12-06T10:00:00Z",
    externalId: "ext-1",
  };

  it("refuse tout ce qui n'est pas un objet", () => {
    expect(lireResultatWifiInvite(null)).toBeNull();
    expect(lireResultatWifiInvite("rotation")).toBeNull();
    expect(lireResultatWifiInvite([])).toBeNull();
  });

  it("accepte une rotation complète et normalise la date", () => {
    expect(lireResultatWifiInvite(rotationValide)).toMatchObject({
      statut: "rotation",
      cle: "motdepasse-123",
      ssid: "LCD-5G",
      externalId: "ext-1",
    });
  });

  it("invalide toute rotation dont un champ manque ou sort des normes", () => {
    for (const alteration of [
      { cle: "" },
      { cle: "court" },
      { ssid: "" },
      { ssid: "   " },
      { expireLe: "pas-une-date" },
      { externalId: "" },
    ]) {
      expect(
        lireResultatWifiInvite({ ...rotationValide, ...alteration }),
        JSON.stringify(alteration),
      ).toBeNull();
    }
  });

  it("accepte une clé conservée, avec ou sans date exploitable", () => {
    const base = {
      statut: "conservee",
      cle: "ancienne-cle",
      ssid: "LCD-Legacy",
      motif: "encore_valable",
    };
    expect(lireResultatWifiInvite(base)).toMatchObject({
      statut: "conservee",
      expireLe: null,
      externalId: null,
    });
    expect(
      lireResultatWifiInvite({
        ...base,
        expireLe: "pas-une-date",
        externalId: "ext-2",
      }),
    ).toMatchObject({ expireLe: null, externalId: "ext-2" });
    expect(
      lireResultatWifiInvite({ ...base, expireLe: "2026-12-06T10:00:00Z" }),
    ).toMatchObject({ expireLe: "2026-12-06T10:00:00.000Z" });
  });

  it("refuse une conservation sans clé, sans SSID ou au motif inconnu", () => {
    const base = {
      statut: "conservee",
      cle: "ancienne-cle",
      ssid: "LCD-Legacy",
      motif: "encore_valable",
    };
    expect(lireResultatWifiInvite({ ...base, cle: "" })).toBeNull();
    expect(lireResultatWifiInvite({ ...base, ssid: "" })).toBeNull();
    expect(lireResultatWifiInvite({ ...base, motif: "autre" })).toBeNull();
  });

  it("accepte les deux replis manuels et refuse un motif inconnu", () => {
    expect(
      lireResultatWifiInvite({
        statut: "repli_manuel",
        motif: "box_indisponible",
      }),
    ).toMatchObject({ statut: "repli_manuel" });
    expect(
      lireResultatWifiInvite({
        statut: "repli_manuel",
        motif: "configuration_incomplete",
      }),
    ).toMatchObject({ statut: "repli_manuel" });
    expect(
      lireResultatWifiInvite({ statut: "repli_manuel", motif: "autre" }),
    ).toBeNull();
    expect(lireResultatWifiInvite({ statut: "inconnu" })).toBeNull();
  });

  it("refuse un réseau principal hors normes", () => {
    expect(
      lireResultatWifiPrincipal({ ssid: "LCD-5G", cle: "motdepasse-123" }),
    ).toEqual({ ssid: "LCD-5G", cle: "motdepasse-123" });
    expect(lireResultatWifiPrincipal({ ssid: "", cle: "motdepasse-123" })).toBeNull();
    expect(lireResultatWifiPrincipal({ ssid: "LCD-5G", cle: "court" })).toBeNull();
    expect(lireResultatWifiPrincipal(null)).toBeNull();
  });
});

describe("charge utile Wi-Fi invité", () => {
  it("normalise une charge complète", () => {
    const payload = exigerPayloadWifiInvite({
      logementCode: "log-1",
      depart: "2026-12-10",
      dureeHeures: 48,
      libelle: "Séjour",
      ssidActuel: "LCD",
      cleActuelle: "motdepasse",
      expireActuelle: "2026-12-11T10:00:00Z",
      externalIdActuel: "ext",
      maxAppareils: 4,
    });
    expect(payload).toMatchObject({
      logementCode: "log-1",
      depart: "2026-12-10",
      dureeHeures: 48,
      libelle: "Séjour",
      maxAppareils: 4,
    });
  });

  it("refuse une charge incomplète ou une durée hors bornes", () => {
    const base = {
      logementCode: "log-1",
      depart: "2026-12-10",
      dureeHeures: 24,
    };
    for (const alteration of [
      { logementCode: "" },
      { depart: "10-12-2026" },
      { dureeHeures: 0 },
      { dureeHeures: 91 * 24 },
      { dureeHeures: "24" },
      { dureeHeures: Number.NaN },
    ]) {
      expect(
        () =>
          exigerPayloadWifiInvite({
            ...base,
            ...alteration,
          } as Record<string, unknown>),
        JSON.stringify(alteration),
      ).toThrow(ErreurMetier);
    }
  });

  it("laisse libelle vide et maxAppareils absent quand ils ne sont pas fournis", () => {
    const payload = exigerPayloadWifiInvite({
      logementCode: "log-1",
      depart: "2026-12-10",
      dureeHeures: 24,
      maxAppareils: "quatre",
    });
    expect(payload.libelle).toBe("");
    expect(payload.maxAppareils).toBeUndefined();
  });
});
