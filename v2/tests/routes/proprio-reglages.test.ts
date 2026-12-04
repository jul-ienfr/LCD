/**
 * Écran de paramétrage de la prolongation (spec 008, T022 decies).
 *
 * Ce que ces tests protègent :
 *
 *  - une politique inconnue est refusée avant toute écriture ;
 *  - la remise est saisie en POURCENT et stockée en points de base ;
 *  - un propriétaire ne peut pas changer la politique d'un logement qu'il ne
 *    possède pas, même en changeant l'identifiant du formulaire ;
 *  - le changement est tracé.
 */

import { describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({
  ecritures: [] as Array<{ logementId: string; politique: string; remiseBp: number }>,
  traces: [] as Array<Record<string, unknown>>,
  possedes: [{ id: "log-1", nom: "Studio", code: "log1" }],
}));

vi.mock("@/lib/server/session", () => ({
  requireRole: () => ({
    user: { email: "prop@test", id: "u-prop", role: "proprietaire" },
  }),
  tenantIdDeSession: () => "tenant-1",
}));

vi.mock("@/lib/server/langue", () => ({ langueRequete: () => "fr" }));
vi.mock("@/lib/logger", () => ({ logErreur: () => {} }));

vi.mock("@/infrastructure/db/client", () => ({
  withTenant: async (_t: string, fn: (tx: unknown) => Promise<unknown>) =>
    fn({
      insert: () => ({
        values: async (valeur: Record<string, unknown>) => {
          etat.traces.push(valeur);
        },
      }),
    }),
}));

vi.mock(
  "@/infrastructure/db/repositories/logement-proprietaire-repository",
  () => ({
    DrizzleLogementProprietaireRepository: class {
      async listerLogements() {
        return etat.possedes;
      }
    },
  }),
);

vi.mock("@/infrastructure/db/repositories/logement-repository", () => ({
  DrizzleLogementRepository: class {
    async listerParTenant() {
      return etat.possedes;
    }
    async definirProlongation(
      _t: string,
      logementId: string,
      data: { politique: string; remiseBp: number },
    ) {
      etat.ecritures.push({ logementId, ...data });
      return { id: logementId, code: "log1" };
    }
  },
}));

import { actions } from "@/routes/proprio/reglages/+page.server";

const enregistrer = actions.enregistrer as NonNullable<
  typeof actions.enregistrer
>;

function requete(champs: Record<string, string>) {
  const donnees = new FormData();
  for (const [cle, valeur] of Object.entries(champs)) donnees.set(cle, valeur);
  return {
    request: { formData: async () => donnees },
    url: new URL("https://lcd.test/proprio/reglages"),
    locals: {},
  };
}

describe("action enregistrer du paramétrage de prolongation", () => {
  it("refuse une politique inconnue sans écrire", async () => {
    etat.ecritures.length = 0;
    const r = (await enregistrer(
      requete({ logementId: "log-1", politique: "gratuit", remiseBp: "10" }) as never,
    )) as { status: number };
    expect(r.status).toBe(400);
    expect(etat.ecritures).toHaveLength(0);
  });

  it("convertit un pourcentage en points de base", async () => {
    etat.ecritures.length = 0;
    await enregistrer(
      requete({ logementId: "log-1", politique: "degressif", remiseBp: "15" }) as never,
    );
    expect(etat.ecritures[0]).toMatchObject({
      logementId: "log-1",
      politique: "degressif",
      remiseBp: 1500,
    });
  });

  it("une remise vide prend le défaut", async () => {
    etat.ecritures.length = 0;
    await enregistrer(
      requete({ logementId: "log-1", politique: "grille_courante" }) as never,
    );
    expect(etat.ecritures[0]?.remiseBp).toBe(1000);
  });

  it("refuse une remise au-delà de 50 %", async () => {
    etat.ecritures.length = 0;
    const r = (await enregistrer(
      requete({ logementId: "log-1", politique: "degressif", remiseBp: "80" }) as never,
    )) as { status: number };
    expect(r.status).toBe(400);
    expect(etat.ecritures).toHaveLength(0);
  });

  it("refuse un logement hors périmètre du propriétaire", async () => {
    etat.ecritures.length = 0;
    const r = (await enregistrer(
      requete({ logementId: "log-autre", politique: "degressif", remiseBp: "10" }) as never,
    )) as { status: number };
    expect(r.status).toBe(403);
    expect(etat.ecritures).toHaveLength(0);
  });

  it("trace le changement avec l'acteur", async () => {
    etat.ecritures.length = 0;
    etat.traces.length = 0;
    await enregistrer(
      requete({ logementId: "log-1", politique: "pleine_nuit", remiseBp: "0" }) as never,
    );
    expect(etat.traces[0]).toMatchObject({
      action: "logement.prolongation",
      qui: "prop@test",
      cible: "log-1",
    });
  });
});
