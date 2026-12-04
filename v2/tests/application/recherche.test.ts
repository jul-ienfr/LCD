import { describe, expect, it } from "vitest";
import type {
  RechercheRepository,
  ResultatRecherche,
} from "@/application/ports/recherche-repository";
import {
  RechercherRefs,
  requeteRechercheValide,
} from "@/application/use-cases/recherche";

class RechercheMemoire implements RechercheRepository {
  appels: {
    tenantId: string;
    q: string;
    limite: number;
    logementsAutorises?: readonly string[] | null;
  }[] = [];
  resultats: ResultatRecherche[] = [];

  async chercher(
    tenantId: string,
    q: string,
    limite: number,
    logementsAutorises?: readonly string[] | null,
  ): Promise<ResultatRecherche[]> {
    this.appels.push({ tenantId, q, limite, logementsAutorises });
    return this.resultats;
  }
}

const resultat: ResultatRecherche = {
  id: "r1",
  categorie: "reservation",
  ref: "RESA-2026-001",
  titre: "Dupont",
  detail: "2026-11-01 → 2026-11-05",
  date: "2026-11-01",
  href: "/hote/planning?mois=2026-11",
};

describe("RechercherRefs", () => {
  it("borne la requête entre 2 et 80 caractères", () => {
    expect(requeteRechercheValide("a")).toBe(false);
    expect(requeteRechercheValide("ab")).toBe(true);
    expect(requeteRechercheValide("a".repeat(80))).toBe(true);
    expect(requeteRechercheValide("a".repeat(81))).toBe(false);
    expect(requeteRechercheValide("   ")).toBe(false);
  });

  it("n'interroge pas le dépôt pour une requête vide ou trop courte", async () => {
    const depot = new RechercheMemoire();
    const useCase = new RechercherRefs(depot);
    expect(await useCase.executer("t1", "")).toEqual([]);
    expect(await useCase.executer("t1", " a ")).toEqual([]);
    expect(depot.appels).toEqual([]);
  });

  it("nettoie la requête et transmet le tenant", async () => {
    const depot = new RechercheMemoire();
    depot.resultats = [resultat];
    const useCase = new RechercherRefs(depot);
    const trouves = await useCase.executer("t1", "  RESA-2026-001  ");
    expect(trouves).toEqual([resultat]);
    expect(depot.appels).toEqual([
      {
        tenantId: "t1",
        q: "RESA-2026-001",
        limite: 40,
        logementsAutorises: null,
      },
    ]);
  });

  it("transmet le périmètre du compte au dépôt", async () => {
    const depot = new RechercheMemoire();
    const useCase = new RechercherRefs(depot);
    await useCase.executer("t1", "villa", ["log-1", "log-2"]);
    expect(depot.appels[0]?.logementsAutorises).toEqual(["log-1", "log-2"]);
  });

  it("un compte restreint sans logement ne trouve rien", async () => {
    const depot = new RechercheMemoire();
    depot.resultats = [resultat];
    const useCase = new RechercherRefs(depot);
    // La liste vide est un périmètre fermé, pas « tout » : le dépôt doit
    // pouvoir la distinguer de `null`.
    await useCase.executer("t1", "villa", []);
    expect(depot.appels[0]?.logementsAutorises).toEqual([]);
  });
});
