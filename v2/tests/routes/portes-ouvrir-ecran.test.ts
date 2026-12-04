/**
 * Écran Portes : action d'ouverture (spec 007, US4).
 *
 * Ce qui est vérifié ici, et qui ne peut pas l'être par le test navigateur :
 *  - sans `confirmation=ouvrir`, l'action refuse et **n'appelle rien** ;
 *  - avec la confirmation, elle délègue au service partagé et traduit le motif
 *    en clé d'i18n, jamais en texte brut.
 *
 * Le service est remplacé : l'action est testée pour sa règle, pas pour son
 * transport.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({
  appels: [] as Array<Record<string, unknown>>,
  issue: { type: "resultat", resultat: { outcome: "performed", reason: "" } } as
    | { type: "resultat"; resultat: { outcome: string; reason: string } }
    | { type: "hors_tenant" },
}));

vi.mock("@/lib/server/service-ouverture", () => ({
  ouvrirDepuisLcd: async (demande: Record<string, unknown>) => {
    etat.appels.push(demande);
    return etat.issue;
  },
}));

vi.mock("@/lib/server/perimetre", () => ({
  perimetreDeSession: async () => ({
    portee: "tenant",
    toutLeTenant: true,
    attributions: [],
    niveaux: new Map(),
  }),
}));

vi.mock("@/lib/server/session", () => ({
  requireRole: () => ({ user: { email: "hote@test", id: "u1" } }),
  tenantIdDeSession: () => "tenant-1",
}));

vi.mock("@/infrastructure/db/repositories/portes-repository", () => ({
  DrizzlePortesRepository: class {
    async listerSites() { return []; }
    async listerInventaire() { return []; }
    async listerIntercoms() { return []; }
  },
}));

vi.mock("@/infrastructure/db/repositories/logement-repository", () => ({
  DrizzleLogementRepository: class {
    async listerParTenant() { return []; }
  },
}));

vi.mock("@/lib/server/sites-config", () => ({ etatBox: async () => ({ enLigne: false }) }));
vi.mock("@/lib/server/langue", () => ({ langueRequete: () => "fr" }));
vi.mock("@/lib/logger", () => ({ logErreur: () => {} }));

import { actions } from "@/routes/hote/portes/+page.server";

/**
 * `actions.ouvrir` est typé optionnel par SvelteKit (une page peut ne pas
 * définir une action). Ici elle existe : on le déclare une fois.
 */
const ouvrir = actions.ouvrir as NonNullable<typeof actions.ouvrir>;

function requete(champs: Record<string, string>): {
  request: { formData: () => Promise<FormData> };
  url: URL;
  locals: Record<string, unknown>;
} {
  const donnees = new FormData();
  for (const [cle, valeur] of Object.entries(champs)) donnees.set(cle, valeur);
  return {
    request: { formData: async () => donnees },
    url: new URL("https://lcd.test/hote/portes"),
    locals: {},
  };
}

beforeEach(() => {
  etat.appels.length = 0;
  etat.issue = {
    type: "resultat",
    resultat: { outcome: "performed", reason: "" },
  };
});

describe("action ouvrir de l'écran Portes", () => {
  it("refuse sans confirmation explicite et n'appelle pas le service", async () => {
    const resultat = await ouvrir(
      requete({ porteId: "p1", logementId: "l1" }) as never,
    );
    expect(resultat).toEqual({ erreur: "ouvrirConfirmationRequise" });
    expect(etat.appels).toHaveLength(0);
  });

  it("ouvre avec confirmation et retourne un succès traduit", async () => {
    const resultat = await ouvrir(
      requete({ confirmation: "ouvrir", porteId: "p1", logementId: "l1" }) as never,
    );
    expect(resultat).toEqual({ ok: "ouvrirSucces" });
    expect(etat.appels).toHaveLength(1);
    expect(etat.appels[0]).toMatchObject({
      tenantId: "tenant-1",
      porteId: "p1",
      logementId: "l1",
      confirme: true,
      source: "manuel",
    });
  });

  it("traduit un refus de cooldown en clé d'i18n", async () => {
    etat.issue = {
      type: "resultat",
      resultat: { outcome: "refused", reason: "cooldown_active" },
    };
    const resultat = await ouvrir(
      requete({ confirmation: "ouvrir", porteId: "p1", logementId: "l1" }) as never,
    );
    expect(resultat).toEqual({ erreur: "ouvrirCooldown" });
  });

  it("traduit une box injoignable en clé d'i18n", async () => {
    etat.issue = {
      type: "resultat",
      resultat: { outcome: "failed", reason: "box_injoignable" },
    };
    const resultat = await ouvrir(
      requete({ confirmation: "ouvrir", porteId: "p1", logementId: "l1" }) as never,
    );
    expect(resultat).toEqual({ erreur: "ouvrirBoxInjoignable" });
  });

  it("refuse un logement hors tenant sans rien ouvrir", async () => {
    etat.issue = { type: "hors_tenant" };
    const resultat = await ouvrir(
      requete({ confirmation: "ouvrir", porteId: "p1", logementId: "l1" }) as never,
    );
    expect(resultat).toEqual({ erreur: "ouvrirNonAutorise" });
  });

  it("exige les deux identifiants", async () => {
    const resultat = await ouvrir(
      requete({ confirmation: "ouvrir", porteId: "p1" }) as never,
    );
    expect(resultat).toEqual({ erreur: "erreurChampsRequis" });
    expect(etat.appels).toHaveLength(0);
  });
});