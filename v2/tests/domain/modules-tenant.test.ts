import { describe, expect, it } from "vitest";
import {
  CHEMINS_EXACTS_OUVERTS,
  CHEMINS_TOUJOURS_OUVERTS,
  cheminBloque,
  cheminToujoursOuvert,
  doitFermerModule,
  FLAGS_TENANT,
  moduleDeChemin,
  moduleFerme,
  modulesDesactives,
  prefixeCouvre,
  ROUTES_MODULES,
} from "@/domain/modules-tenant";

/**
 * SC-011 : un module décoché par le super-admin ferme réellement ses écrans.
 * Les règles sont pures : aucun flag posé ne ferme rien, et les chemins de
 * sécurité/réglages restent toujours ouverts.
 */

describe("modules par tenant — règles pures", () => {
  it("compare les préfixes sur les segments, pas sur les caractères", () => {
    expect(prefixeCouvre("/api/v1", "/api/v1/logements")).toBe(true);
    expect(prefixeCouvre("/api/v1", "/api/v10")).toBe(false);
    expect(prefixeCouvre("/api/calendrier", "/api/calendrier/x?t=1")).toBe(true);
    expect(prefixeCouvre("/hote", "/hôte")).toBe(false);
  });

  it("rattache chaque chemin au module attendu", () => {
    expect(moduleDeChemin("/hote/planning/canaux")).toBe("distribution");
    expect(moduleDeChemin("/api/calendrier/abc")).toBe("distribution");
    expect(moduleDeChemin("/hote/integrations/api")).toBe("api");
    expect(moduleDeChemin("/hote/integrations/serrure")).toBe("integrations");
    expect(moduleDeChemin("/hote/factures")).toBeNull();
  });

  it("n'annonce que des modules connus et des préfixes absolus", () => {
    for (const entree of ROUTES_MODULES) {
      expect(FLAGS_TENANT).toContain(entree.module);
      expect(entree.prefixe.startsWith("/")).toBe(true);
      expect(entree.portee.length).toBeGreaterThan(0);
    }
  });

  it("ne ferme rien tant qu'aucun flag n'est écrit", () => {
    expect(modulesDesactives(null).size).toBe(0);
    expect(cheminBloque("/hote/planning/canaux", null)).toBe(false);
    expect(
      doitFermerModule({
        chemin: "/hote/planning/canaux",
        flags: null,
        superAdmin: false,
      }),
    ).toBe(false);
  });

  it("ferme le module explicitement décoché et laisse les autres ouverts", () => {
    const flags = { distribution: false, inbox: true };
    expect(cheminBloque("/hote/planning/canaux", flags)).toBe(true);
    expect(cheminBloque("/api/calendrier/abc", flags)).toBe(true);
    expect(cheminBloque("/hote/messages", flags)).toBe(false);
    // Un module jamais écrit est fermé dès qu'un autre flag existe : seule
    // une activation explicite ouvre un module.
    expect(cheminBloque("/hote/prix", flags)).toBe(true);
  });

  it("ne ferme jamais le règlement d'un séjour déjà réservé", () => {
    const siteFerme = { site_paiement: false };
    // La vente directe est fermée…
    expect(cheminBloque("/reserver", siteFerme)).toBe(true);
    expect(
      doitFermerModule({
        chemin: "/reserver",
        flags: siteFerme,
        superAdmin: false,
      }),
    ).toBe(true);
    // …mais un voyageur qui a déjà réservé peut consulter et payer.
    expect(cheminBloque("/reserver/RES-123", siteFerme)).toBe(false);
    expect(cheminBloque("/reserver/RES-123/checkout", siteFerme)).toBe(false);
    expect(
      doitFermerModule({
        chemin: "/reserver/RES-123/checkout",
        flags: siteFerme,
        superAdmin: false,
      }),
    ).toBe(false);
  });

  it("expose moduleFerme, cohérent avec cheminBloque", () => {
    const flags = { distribution: true, inbox: false };
    expect(moduleFerme(flags, "distribution")).toBe(false);
    expect(moduleFerme(flags, "inbox")).toBe(true);
    expect(moduleFerme(flags, "pricing")).toBe(true);
    // Aucun flag écrit : rien n'est fermé, même pour un module absent.
    expect(moduleFerme(null, "inbox")).toBe(false);
    expect(moduleFerme(undefined, "inbox")).toBe(false);
    expect(modulesDesactives(flags)).toEqual(
      new Set(["site_paiement", "inbox", "pricing", "reporting", "api", "integrations"]),
    );
  });

  it("garde toujours ouverts les chemins de sécurité et de sortie", () => {
    const toutFerme = Object.fromEntries(
      FLAGS_TENANT.map((flag) => [flag, false]),
    );
    for (const chemin of [...CHEMINS_TOUJOURS_OUVERTS, ...CHEMINS_EXACTS_OUVERTS]) {
      expect(cheminToujoursOuvert(chemin)).toBe(true);
      expect(
        doitFermerModule({ chemin, flags: toutFerme, superAdmin: false }),
      ).toBe(false);
    }
    expect(
      doitFermerModule({
        chemin: "/hote/securite",
        flags: toutFerme,
        superAdmin: false,
      }),
    ).toBe(false);
  });

  it("n'ouvre que /hote lui-même, pas tous les écrans staff", () => {
    const toutFerme = Object.fromEntries(
      FLAGS_TENANT.map((flag) => [flag, false]),
    );
    // Le tableau de bord est la cible du refus : il doit s'ouvrir, avec ou
    // sans paramètre, avec ou sans barre finale.
    expect(cheminToujoursOuvert("/hote")).toBe(true);
    expect(cheminToujoursOuvert("/hote/")).toBe(true);
    expect(cheminToujoursOuvert("/hote?moduleFerme=inbox")).toBe(true);
    // Un préfixe aurait ouvert tout ceci : c'était le défaut corrigé.
    expect(cheminToujoursOuvert("/hote/messages")).toBe(false);
    expect(cheminToujoursOuvert("/hote/prix")).toBe(false);
    expect(cheminToujoursOuvert("/hote/planning/canaux")).toBe(false);
    expect(
      doitFermerModule({
        chemin: "/hote/messages",
        flags: toutFerme,
        superAdmin: false,
      }),
    ).toBe(true);
  });

  it("laisse le super-admin passer partout", () => {
    expect(
      doitFermerModule({
        chemin: "/hote/planning/canaux",
        flags: { distribution: false },
        superAdmin: true,
      }),
    ).toBe(false);
  });

  it("ne ferme pas un chemin qui n'appartient à aucun module", () => {
    expect(
      doitFermerModule({
        chemin: "/hote/factures",
        flags: { distribution: false },
        superAdmin: false,
      }),
    ).toBe(false);
  });
});
