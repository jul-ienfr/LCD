import { describe, expect, it } from "vitest";
import {
  choisirFormatActif,
  estFormatElectronique,
  formatsActifsValides,
  formatsParDefautPourPays,
  nomFichierElectronique,
  parametresFacturationParDefaut,
  paysFacturationValide,
  transitionElectroniqueValide,
} from "@/domain/facturation-electronique";

describe("facturation électronique — domaine (spec 011)", () => {
  it("encadre les transitions du cycle électronique", () => {
    expect(transitionElectroniqueValide("non_emise", "emise")).toBe(true);
    expect(transitionElectroniqueValide("echec", "emise")).toBe(true);
    expect(transitionElectroniqueValide("emise", "annulee")).toBe(true);
    expect(transitionElectroniqueValide("emise", "emise")).toBe(false);
    expect(transitionElectroniqueValide("annulee", "emise")).toBe(false);
  });

  it("valide le pays et les formats actifs", () => {
    expect(paysFacturationValide("FR")).toBe(true);
    expect(paysFacturationValide("DE")).toBe(true);
    expect(paysFacturationValide("fr")).toBe(false);
    expect(paysFacturationValide("FRA")).toBe(false);
    expect(estFormatElectronique("ubl")).toBe(true);
    expect(estFormatElectronique("pdf")).toBe(false);
    expect(formatsActifsValides([])).toBe(false);
    expect(formatsActifsValides(["ubl", "ubl"])).toBe(false);
    expect(formatsActifsValides(["xml"])).toBe(false);
    expect(formatsActifsValides(["factur-x", "ubl"])).toBe(true);
  });

  it("propose un format par défaut selon le pays et le choix du tenant", () => {
    expect(formatsParDefautPourPays("FR")).toEqual(["factur-x"]);
    expect(formatsParDefautPourPays("DE")).toEqual(["ubl"]);
    expect(
      choisirFormatActif({ pays: "FR", formats: ["ubl", "cii"] }),
    ).toBe("ubl");
    expect(choisirFormatActif({ pays: "FR", formats: [] })).toBe("factur-x");
    expect(choisirFormatActif({ pays: "DE", formats: [] })).toBe("ubl");
  });

  it("nomme le fichier et fournit les paramètres par défaut", () => {
    expect(nomFichierElectronique("FAC-2026-0001", "factur-x")).toBe(
      "FAC-2026-0001.factur-x.xml",
    );
    expect(parametresFacturationParDefaut("t1")).toEqual({
      tenantId: "t1",
      pays: "FR",
      formats: ["factur-x"],
    });
  });
});
