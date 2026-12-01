/**
 * Cadences des tâches et règles d'escalade modifiables sans redéploiement
 * (spec 006, FR-014 et FR-050).
 *
 * Ces deux réglages suivent le même mécanisme que les seuils d'alerte : une
 * valeur en `parametres_site` remplace le défaut, un cache de 60 s évite un
 * SELECT par contrôle, et une valeur illisible ou aberrante retombe sur le
 * défaut — jamais sur une valeur qui rendrait un contrôle muet.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({
  valeurs: new Map<string, string>(),
  lectures: 0,
  ecritures: [] as { cle: string; valeur: string }[],
  casse: false,
}));

vi.mock("@/infrastructure/db/repositories/parametres-site-repository", () => ({
  DrizzleParametresSiteRepository: class {
    async lire(cle: string) {
      etat.lectures += 1;
      if (etat.casse) throw new Error("base injoignable");
      return etat.valeurs.get(cle) ?? null;
    }
    async ecrire(cle: string, valeur: string) {
      if (etat.casse) throw new Error("base injoignable");
      etat.valeurs.set(cle, valeur);
      etat.ecritures.push({ cle, valeur });
    }
  },
}));

import {
  CADENCE_MAX_MINUTES,
  CADENCE_MIN_MINUTES,
  ecrireCadenceTache,
  ecrireCadencesTaches,
  invaliderCacheCadences,
  lireCadenceTache,
  lireCadencesTaches,
} from "@/lib/server/cadences-taches";
import {
  ecrireReglesEscalade,
  invaliderCacheReglesEscalade,
  lireReglesEscalade,
} from "@/lib/server/regles-escalade";
import { REGLES_ESCALADE_DEFAUT } from "@/domain/escalade-messagerie";
import { TACHES_PLANIFIEES } from "@/lib/server/registre-taches";

beforeEach(() => {
  etat.valeurs.clear();
  etat.lectures = 0;
  etat.ecritures.length = 0;
  etat.casse = false;
  invaliderCacheCadences();
  invaliderCacheReglesEscalade();
});

describe("cadences des tâches (FR-014)", () => {
  it("sert la cadence du référentiel par défaut", async () => {
    const cadences = await lireCadencesTaches();
    expect(Object.keys(cadences).sort()).toEqual(
      TACHES_PLANIFIEES.map((tache) => tache.nom).sort(),
    );
    for (const tache of TACHES_PLANIFIEES) {
      expect(cadences[tache.nom]).toBe(tache.cadenceMinutes);
    }
  });

  it("une cadence enregistrée remplace le défaut, sans redéploiement", async () => {
    etat.valeurs.set("tache.cadence.sync-ota", "10");
    expect(await lireCadenceTache("sync-ota")).toBe(10);
    // Les autres tâches gardent leur cadence de référentiel.
    expect(await lireCadenceTache("sync-fournisseurs")).toBe(15);
  });

  it("borne une cadence aberrante au lieu de l'accepter", async () => {
    etat.valeurs.set("tache.cadence.sync-ota", "0");
    expect(await lireCadenceTache("sync-ota")).toBe(CADENCE_MIN_MINUTES);
    invaliderCacheCadences();
    etat.valeurs.set("tache.cadence.sync-ota", String(CADENCE_MAX_MINUTES * 4));
    expect(await lireCadenceTache("sync-ota")).toBe(CADENCE_MAX_MINUTES);
  });

  it("ignore une valeur illisible et retombe sur le référentiel", async () => {
    etat.valeurs.set("tache.cadence.sync-ota", "beaucoup");
    expect(await lireCadenceTache("sync-ota")).toBe(5);
  });

  it("un effacement (valeur vide) rend la cadence du référentiel", async () => {
    await ecrireCadenceTache("sync-ota", 20);
    expect(await lireCadenceTache("sync-ota")).toBe(20);
    await ecrireCadenceTache("sync-ota", null);
    expect(await lireCadenceTache("sync-ota")).toBe(5);
    expect(etat.valeurs.get("tache.cadence.sync-ota")).toBe("");
  });

  it("refuse d'écrire une cadence pour une tâche inconnue", async () => {
    await expect(ecrireCadenceTache("tache-fantome", 10)).rejects.toThrow(
      /Tâche inconnue/,
    );
    expect(await lireCadenceTache("tache-fantome")).toBeNull();
  });

  it("écrit plusieurs cadences et rend les valeurs effectives", async () => {
    const apres = await ecrireCadencesTaches({
      "sync-ota": 10,
      "sync-fournisseurs": null,
    });
    expect(apres["sync-ota"]).toBe(10);
    expect(apres["sync-fournisseurs"]).toBe(15);
  });

  it("met le résultat en cache, puis l'invalide explicitement", async () => {
    await lireCadencesTaches();
    const premier = etat.lectures;
    await lireCadencesTaches();
    expect(etat.lectures).toBe(premier);
    invaliderCacheCadences();
    await lireCadencesTaches();
    expect(etat.lectures).toBeGreaterThan(premier);
  });

  it("base injoignable : le référentiel reste la vérité", async () => {
    etat.casse = true;
    const cadences = await lireCadencesTaches();
    for (const tache of TACHES_PLANIFIEES) {
      expect(cadences[tache.nom]).toBe(tache.cadenceMinutes);
    }
  });
});

describe("règles d'escalade messagerie (FR-050)", () => {
  it("sert les règles par défaut du domaine", async () => {
    const regles = await lireReglesEscalade();
    expect(regles.delaiPremiereReponseMinutes).toBe(
      REGLES_ESCALADE_DEFAUT.delaiPremiereReponseMinutes,
    );
    expect([...regles.motsClesUrgence]).toEqual([
      ...REGLES_ESCALADE_DEFAUT.motsClesUrgence,
    ]);
  });

  it("lit un délai et une liste de mots-clés enregistrés en base", async () => {
    etat.valeurs.set("escalade.delai_premiere_reponse_minutes", "30");
    etat.valeurs.set("escalade.mots_cles_urgence", "urgent, fuite ,gaz");
    const regles = await lireReglesEscalade();
    expect(regles.delaiPremiereReponseMinutes).toBe(30);
    expect([...regles.motsClesUrgence]).toEqual(["urgent", "fuite", "gaz"]);
  });

  it("un délai 0 désactive la règle sans perdre les mots-clés", async () => {
    etat.valeurs.set("escalade.delai_premiere_reponse_minutes", "0");
    const regles = await lireReglesEscalade();
    expect(regles.delaiPremiereReponseMinutes).toBe(0);
    expect(regles.motsClesUrgence.length).toBeGreaterThan(0);
  });

  it("une valeur aberrante retombe sur le défaut", async () => {
    etat.valeurs.set("escalade.delai_premiere_reponse_minutes", "jamais");
    expect((await lireReglesEscalade()).delaiPremiereReponseMinutes).toBe(
      REGLES_ESCALADE_DEFAUT.delaiPremiereReponseMinutes,
    );
    invaliderCacheReglesEscalade();
    etat.valeurs.set("escalade.mots_cles_urgence", " , , ");
    expect([...(await lireReglesEscalade()).motsClesUrgence]).toEqual([
      ...REGLES_ESCALADE_DEFAUT.motsClesUrgence,
    ]);
  });

  it("écrit un patch partiel et renvoie les règles effectives", async () => {
    const apres = await ecrireReglesEscalade({
      delaiPremiereReponseMinutes: 45,
      motsClesUrgence: ["urgent", "dégât"],
    });
    expect(apres.delaiPremiereReponseMinutes).toBe(45);
    expect(etat.valeurs.get("escalade.delai_premiere_reponse_minutes")).toBe(
      "45",
    );
    expect(etat.valeurs.get("escalade.mots_cles_urgence")).toBe("urgent,dégât");
  });

  it("n'écrit que le champ fourni", async () => {
    await ecrireReglesEscalade({ delaiPremiereReponseMinutes: 90 });
    expect(etat.ecritures.map((e) => e.cle)).toEqual([
      "escalade.delai_premiere_reponse_minutes",
    ]);
  });

  it("base injoignable : les règles du domaine restent la vérité", async () => {
    etat.casse = true;
    expect(await lireReglesEscalade()).toEqual(REGLES_ESCALADE_DEFAUT);
  });
});
