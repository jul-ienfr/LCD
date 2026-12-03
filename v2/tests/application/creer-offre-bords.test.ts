import { describe, expect, it } from "vitest";
import { CreerOffre } from "@/application/use-cases/creer-offre";
import { CreerProspect } from "@/application/use-cases/creer-prospect";
import { OffreRepositoryMemoire } from "../helpers/offre-repository-memoire";
import { ProspectRepositoryMemoire } from "../helpers/prospect-repository-memoire";

const tenantId = "[CARD_1]-8111-111111111111";

describe("CreerProspect", () => {
  it("crée un prospect avec ses valeurs par défaut", async () => {
    const repo = new ProspectRepositoryMemoire();
    const prospect = await new CreerProspect(repo).executer({
      tenantId,
      nom: "  Camille Durand  ",
    });

    expect(prospect.nom).toBe("Camille Durand");
    expect(prospect.email).toBeNull();
    expect(prospect.source).toBe("manuel");
    expect(await repo.lister(tenantId)).toHaveLength(1);
  });

  it("normalise email, téléphone et source fournis", async () => {
    const repo = new ProspectRepositoryMemoire();
    const prospect = await new CreerProspect(repo).executer({
      tenantId,
      nom: "Camille",
      email: "  CAMILLE@Example.COM  ",
      telephone: "  0612345678  ",
      source: "  site  ",
      notes: "  Intéressée  ",
    });

    expect(prospect.email).toBe("camille@example.com");
    expect(prospect.telephone).toBe("0612345678");
    expect(prospect.source).toBe("site");
    expect(prospect.notes).toBe("Intéressée");
  });

  it("refuse un nom, un email, un téléphone ou des notes invalides", async () => {
    const repo = new ProspectRepositoryMemoire();
    const cas = new CreerProspect(repo);

    await expect(
      cas.executer({ tenantId, nom: "x" }),
    ).rejects.toMatchObject({ code: "PROSPECT_INVALIDE" });
    await expect(
      cas.executer({ tenantId, nom: "Camille", email: "pas-un-email" }),
    ).rejects.toMatchObject({ code: "PROSPECT_INVALIDE" });
    await expect(
      cas.executer({
        tenantId,
        nom: "Camille",
        telephone: "0".repeat(41),
      }),
    ).rejects.toMatchObject({ code: "PROSPECT_INVALIDE" });
    await expect(
      cas.executer({ tenantId, nom: "Camille", notes: "n".repeat(2001) }),
    ).rejects.toMatchObject({ code: "PROSPECT_INVALIDE" });
  });
});

describe("CreerOffre", () => {
  it("crée une offre rattachée à un prospect existant", async () => {
    const prospects = new ProspectRepositoryMemoire();
    const prospect = await new CreerProspect(prospects).executer({
      tenantId,
      nom: "Camille",
    });
    const offres = new OffreRepositoryMemoire();
    const offre = await new CreerOffre(offres, prospects).executer({
      tenantId,
      prospectId: prospect.id,
      titre: "  Offre villa  ",
      montantCentimes: 250_000,
      notes: "  Remise fidélité  ",
    });

    expect(offre.titre).toBe("Offre villa");
    expect(offre.notes).toBe("Remise fidélité");
    expect(offre.logementId).toBeNull();
    expect(offre.statut).toBe("brouillon");
  });

  it("refuse un titre ou un montant invalide", async () => {
    const prospects = new ProspectRepositoryMemoire();
    const cas = new CreerOffre(new OffreRepositoryMemoire(), prospects);
    await expect(
      cas.executer({
        tenantId,
        prospectId: "p",
        titre: "x",
        montantCentimes: 100,
      }),
    ).rejects.toMatchObject({ code: "OFFRE_INVALIDE" });
  });

  it("refuse un prospect introuvable", async () => {
    const cas = new CreerOffre(
      new OffreRepositoryMemoire(),
      new ProspectRepositoryMemoire(),
    );
    await expect(
      cas.executer({
        tenantId,
        prospectId: "absent",
        titre: "Offre valide",
        montantCentimes: 100,
      }),
    ).rejects.toMatchObject({ code: "PROSPECT_INVALIDE" });
  });
});
