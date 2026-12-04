/**
 * Écrans de contrôle HA et parité i18n (spec 008, T030-T034).
 *
 * Ce que ces tests protègent :
 *
 *  - l'action `/hote/ha` déduit le profil du RÔLE de session, jamais d'un
 *    champ du formulaire : un gestionnaire ne peut pas se dire admin ;
 *  - un refus du service remonte tel quel (`ok: false`) sans être maquillé
 *    en succès ;
 *  - les cinq dictionnaires portent exactement les mêmes clés — une clé
 *    oubliée en allemand afficherait `undefined` sur l'écran.
 */

import { describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({
  appels: [] as Array<Record<string, unknown>>,
  resultat: { outcome: "performed", reason: "ok", capacite: "c", cible: "x" } as Record<string, unknown>,
  role: "hote" as string,
}));

vi.mock("@/lib/server/session", () => ({
  requireRole: () => ({
    user: { email: "personne@test", id: "u1", role: etat.role },
  }),
  tenantIdDeSession: () => "tenant-1",
}));

vi.mock("@/lib/server/langue", () => ({ langueRequete: () => "fr" }));
vi.mock("@/lib/server/perimetre", () => ({
  perimetreDeSession: async () => ({
    portee: "tenant",
    toutLeTenant: true,
    attributions: [],
    niveaux: new Map(),
  }),
}));
vi.mock("@/lib/logger", () => ({ logErreur: () => {} }));

vi.mock("@/lib/server/service-commande-ha", () => ({
  commanderDepuisLcd: async (demande: Record<string, unknown>) => {
    etat.appels.push(demande);
    return etat.resultat;
  },
}));

import { actions } from "@/routes/hote/ha/+page.server";
import { traductionsHa } from "@/lib/i18n-ha";

const commander = actions.commander as NonNullable<typeof actions.commander>;

function requete(champs: Record<string, string>) {
  const donnees = new FormData();
  for (const [cle, valeur] of Object.entries(champs)) donnees.set(cle, valeur);
  return {
    request: { formData: async () => donnees },
    url: new URL("https://lcd.test/hote/ha"),
    locals: {},
  };
}

const champs = {
  logementId: "log-1",
  capacite: "consigne_clim",
  cible: "clim_salon",
  valeur: "22",
  ref: "ref-1",
};

describe("action commander de l'écran /hote/ha", () => {
  it("envoie le profil gestionnaire pour un hôte", async () => {
    etat.appels.length = 0;
    etat.role = "hote";
    await commander(requete(champs) as never);
    expect(etat.appels[0]).toMatchObject({
      tenantId: "tenant-1",
      logementId: "log-1",
      capacite: "consigne_clim",
      cible: "clim_salon",
      valeur: 22,
      profil: "gestionnaire",
    });
  });

  it("envoie le profil administrateur pour un admin", async () => {
    etat.appels.length = 0;
    etat.role = "admin";
    await commander(requete(champs) as never);
    expect(etat.appels[0]?.profil).toBe("admin");
  });

  it("ignore un profil glissé dans le formulaire", async () => {
    etat.appels.length = 0;
    etat.role = "hote";
    await commander(requete({ ...champs, profil: "admin" }) as never);
    expect(etat.appels[0]?.profil).toBe("gestionnaire");
  });

  it("ne présente pas un refus comme un succès", async () => {
    etat.role = "hote";
    etat.resultat = { outcome: "refused", reason: "non_autorise" };
    const resultat = await commander(requete(champs) as never);
    expect((resultat as { ok: boolean }).ok).toBe(false);
  });

  it("ne présente pas une commande sans effet comme un succès", async () => {
    etat.resultat = { outcome: "sans_effet", reason: "etat_inchange" };
    const resultat = await commander(requete(champs) as never);
    expect((resultat as { ok: boolean }).ok).toBe(false);
  });

  it("refuse un corps incomplet sans appeler la box", async () => {
    etat.appels.length = 0;
    const resultat = await commander(
      requete({ capacite: "consigne_clim" }) as never,
    );
    expect(resultat).toEqual({ ok: false, erreur: "refuse" });
    expect(etat.appels).toHaveLength(0);
  });
});

describe("parité des dictionnaires HA", () => {
  const fr = traductionsHa("fr");
  const clesFr = Object.keys(fr).sort();

  it.each(["en", "es", "it", "de"])("%s a exactement les clés du français", (langue) => {
    expect(Object.keys(traductionsHa(langue)).sort()).toEqual(clesFr);
  });

  it("aucune traduction n'est vide", () => {
    for (const langue of ["fr", "en", "es", "it", "de"]) {
      const d = traductionsHa(langue);
      for (const [cle, valeur] of Object.entries(d)) {
        if (typeof valeur === "string") {
          expect(valeur.trim(), `${langue}.${cle}`).not.toBe("");
        }
      }
    }
  });

  it("une langue inconnue retombe sur le français", () => {
    expect(traductionsHa("zz")).toEqual(fr);
  });
});
