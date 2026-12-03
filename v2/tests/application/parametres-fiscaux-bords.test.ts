import { describe, expect, it } from "vitest";
import { EnregistrerParametresFiscaux } from "@/application/use-cases/parametres-fiscaux";
import { INCONNU, TENANT } from "../helpers/identifiants-bords";
import { ParametresFiscauxRepositoryMemoire } from "../helpers/parametres-fiscaux-repository-memoire";

const base = {
  tenantId: TENANT,
  tauxTvaBp: 1_000,
  taxeSejourNuitPersonneCentimes: 0,
  taxeSejourPlafondCentimes: null,
  prefixeFacture: "FAC",
};

describe("EnregistrerParametresFiscaux — bords", () => {
  it("refuse une taxe de séjour hors bornes", async () => {
    await expect(
      new EnregistrerParametresFiscaux(
        new ParametresFiscauxRepositoryMemoire(),
      ).executer({
        ...base,
        taxeSejourNuitPersonneCentimes: 100_001,
      }),
    ).rejects.toMatchObject({ code: "FISCALITE_INVALIDE" });

    await expect(
      new EnregistrerParametresFiscaux(
        new ParametresFiscauxRepositoryMemoire(),
      ).executer({
        ...base,
        taxeSejourNuitPersonneCentimes: -1,
      }),
    ).rejects.toMatchObject({ code: "FISCALITE_INVALIDE" });
  });

  it("refuse un plafond de taxe de séjour invalide", async () => {
    await expect(
      new EnregistrerParametresFiscaux(
        new ParametresFiscauxRepositoryMemoire(),
      ).executer({
        ...base,
        taxeSejourPlafondCentimes: 100_001,
      }),
    ).rejects.toMatchObject({ code: "FISCALITE_INVALIDE" });
  });

  it("refuse des mentions légales trop longues", async () => {
    await expect(
      new EnregistrerParametresFiscaux(
        new ParametresFiscauxRepositoryMemoire(),
      ).executer({
        ...base,
        mentionsLegales: "m".repeat(2_001),
      }),
    ).rejects.toMatchObject({ code: "FISCALITE_INVALIDE" });
  });

  it("normalise un préfixe, accepte des mentions vides et un plafond nul", async () => {
    const repo = new ParametresFiscauxRepositoryMemoire();
    const resultat = await new EnregistrerParametresFiscaux(repo).executer({
      ...base,
      tenantId: INCONNU,
      prefixeFacture: "  sej26 ",
      mentionsLegales: "   ",
      taxeSejourPlafondCentimes: 0,
    });
    expect(resultat.prefixeFacture).toBe("SEJ26");
    expect(resultat.mentionsLegales).toBeNull();
    expect(resultat.taxeSejourPlafondCentimes).toBe(0);
  });
});
