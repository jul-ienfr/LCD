import { describe, expect, it } from "vitest";
import { DefinirPrixPlage } from "@/application/use-cases/definir-prix-plage";
import { TarifRepositoryMemoire } from "../helpers/tarif-repository-memoire";

const base = {
  tenantId: "t-prix0001",
  logementId: "l-prix0002",
  dateDebut: "2027-01-01",
  dateFin: "2027-01-03",
  prixCentimes: 15_000,
};

describe("DefinirPrixPlage — validations complémentaires", () => {
  it("exige le tenant et le logement", async () => {
    const cas = new DefinirPrixPlage(new TarifRepositoryMemoire());
    await expect(
      cas.executer({ ...base, tenantId: "" }),
    ).rejects.toMatchObject({ code: "TENANT_INVALIDE" });
    await expect(
      cas.executer({ ...base, logementId: "" }),
    ).rejects.toMatchObject({ code: "TENANT_INVALIDE" });
  });

  it("refuse un prix négatif", async () => {
    await expect(
      new DefinirPrixPlage(new TarifRepositoryMemoire()).executer({
        ...base,
        prixCentimes: -1,
      }),
    ).rejects.toMatchObject({ code: "PRIX_INVALIDE" });
  });

  it("refuse un supplément par personne invalide", async () => {
    await expect(
      new DefinirPrixPlage(new TarifRepositoryMemoire()).executer({
        ...base,
        prixParPersonneCentimes: -5,
      }),
    ).rejects.toMatchObject({ code: "PRIX_INVALIDE" });
  });

  it("refuse un nombre de personnes incluses hors bornes", async () => {
    await expect(
      new DefinirPrixPlage(new TarifRepositoryMemoire()).executer({
        ...base,
        personnesIncluses: 21,
      }),
    ).rejects.toMatchObject({ code: "PRIX_INVALIDE" });
  });

  it("propage une erreur non métier de la plage de dates", async () => {
    const cas = new DefinirPrixPlage(new TarifRepositoryMemoire());
    // Une valeur non textuelle fait échouer la conversion avant le contrôle
    // métier : l'erreur technique est propagée telle quelle.
    await expect(
      cas.executer({
        ...base,
        dateDebut: Symbol("date") as never,
      }),
    ).rejects.toThrow(TypeError);
  });

  it("applique les valeurs par défaut des champs facultatifs", async () => {
    const tarifs = new TarifRepositoryMemoire();
    const resultat = await new DefinirPrixPlage(tarifs).executer(base);
    expect(resultat.tarifs[0]?.personnesIncluses).toBe(2);
    expect(resultat.tarifs[0]?.prixParPersonneCentimes).toBeNull();
    expect(resultat.tarifs[0]?.planTarifaireId).toBeNull();
  });
});
