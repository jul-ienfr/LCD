import { describe, expect, it } from "vitest";
import type { ProspectRepository } from "@/application/ports/prospect-repository";
import { ChangerStatutProspect } from "@/application/use-cases/changer-statut-prospect";
import { CreerProspect } from "@/application/use-cases/creer-prospect";
import { courriel, INCONNU, TENANT } from "../helpers/identifiants-bords";
import { ProspectRepositoryMemoire } from "../helpers/prospect-repository-memoire";

const tenantId = TENANT;

async function creerProspect(repo: ProspectRepositoryMemoire) {
  return new CreerProspect(repo).executer({
    tenantId,
    nom: "M. Dupont",
    email: courriel("dupont"),
    source: "site",
  });
}

describe("ChangerStatutProspect — bords", () => {
  it("refuse un prospect introuvable", async () => {
    await expect(
      new ChangerStatutProspect(new ProspectRepositoryMemoire()).executer({
        tenantId,
        prospectId: INCONNU,
        statut: "qualifie",
      }),
    ).rejects.toMatchObject({ code: "PROSPECT_INVALIDE" });
  });

  it("ne change rien si le statut est déjà le statut courant", async () => {
    const repo = new ProspectRepositoryMemoire();
    const prospect = await creerProspect(repo);
    const resultat = await new ChangerStatutProspect(repo).executer({
      tenantId,
      prospectId: prospect.id,
      statut: "nouveau",
    });
    expect(resultat.id).toBe(prospect.id);
    expect(resultat.statut).toBe("nouveau");
  });

  it("refuse quand la mise à jour retourne null", async () => {
    const memo = new ProspectRepositoryMemoire();
    const prospect = await creerProspect(memo);
    const repo: ProspectRepository = {
      creer: memo.creer.bind(memo),
      lister: memo.lister.bind(memo),
      trouverParId: memo.trouverParId.bind(memo),
      changerStatut: async () => null,
    };
    await expect(
      new ChangerStatutProspect(repo).executer({
        tenantId,
        prospectId: prospect.id,
        statut: "qualifie",
      }),
    ).rejects.toMatchObject({ code: "PROSPECT_INVALIDE" });
  });
});
