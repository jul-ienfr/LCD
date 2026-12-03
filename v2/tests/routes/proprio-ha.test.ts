/**
 * Écran propriétaire HA (spec 008, T032).
 *
 * Ce que ces tests protègent :
 *
 *  - la capacité `ouvrir_porte` est refusée AVANT tout appel, même si un
 *    formulaire la demande : le propriétaire n'ouvre pas à distance ;
 *  - un logement hors périmètre est refusé avant l'appel — sans ce contrôle,
 *    l'action servirait de sonde pour deviner les logements du tenant ;
 *  - le profil envoyé est toujours `proprietaire`, jamais celui du formulaire.
 */

import { describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({
  appels: [] as Array<Record<string, unknown>>,
  possedes: [{ id: "log-1", nom: "Studio" }] as Array<{ id: string; nom: string }>,
  resultat: { outcome: "performed", reason: "ok" } as Record<string, unknown>,
}));

vi.mock("@/lib/server/session", () => ({
  requireRole: () => ({
    user: { email: "prop@test", id: "u-prop", role: "proprietaire" },
  }),
  tenantIdDeSession: () => "tenant-1",
}));

vi.mock("@/lib/server/langue", () => ({ langueRequete: () => "fr" }));
vi.mock("@/lib/logger", () => ({ logErreur: () => {} }));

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

vi.mock("@/lib/server/service-commande-ha", () => ({
  commanderDepuisLcd: async (demande: Record<string, unknown>) => {
    etat.appels.push(demande);
    return etat.resultat;
  },
}));

import { actions } from "@/routes/proprio/ha/+page.server";

const commander = actions.commander as NonNullable<typeof actions.commander>;

function requete(champs: Record<string, string>) {
  const donnees = new FormData();
  for (const [cle, valeur] of Object.entries(champs)) donnees.set(cle, valeur);
  return {
    request: { formData: async () => donnees },
    url: new URL("https://lcd.test/proprio/ha"),
    locals: {},
  };
}

describe("action commander de l'écran propriétaire", () => {
  it("refuse la porte sans appeler la box", async () => {
    etat.appels.length = 0;
    const resultat = await commander(
      requete({
        logementId: "log-1",
        capacite: "ouvrir_porte",
        cible: "hall",
        valeur: "true",
      }) as never,
    );
    expect(resultat).toEqual({ ok: false, erreur: "refuse" });
    expect(etat.appels).toHaveLength(0);
  });

  it("refuse un logement hors périmètre sans appeler la box", async () => {
    etat.appels.length = 0;
    const resultat = await commander(
      requete({
        logementId: "log-autre",
        capacite: "consigne_clim",
        cible: "clim_salon",
        valeur: "22",
      }) as never,
    );
    expect(resultat).toEqual({ ok: false, erreur: "refuse" });
    expect(etat.appels).toHaveLength(0);
  });

  it("envoie une consigne autorisée avec le profil propriétaire", async () => {
    etat.appels.length = 0;
    await commander(
      requete({
        logementId: "log-1",
        capacite: "consigne_clim",
        cible: "clim_salon",
        valeur: "22",
        profil: "admin",
      }) as never,
    );
    expect(etat.appels[0]).toMatchObject({
      tenantId: "tenant-1",
      logementId: "log-1",
      capacite: "consigne_clim",
      valeur: 22,
      profil: "proprietaire",
    });
  });

  it("ne présente pas un refus comme un succès", async () => {
    etat.resultat = { outcome: "refused", reason: "non_autorise" };
    const resultat = await commander(
      requete({
        logementId: "log-1",
        capacite: "consigne_clim",
        cible: "clim_salon",
        valeur: "22",
      }) as never,
    );
    expect((resultat as { ok: boolean }).ok).toBe(false);
  });
});
