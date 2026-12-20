import { describe, expect, it } from "vitest";
import { construireParametresRetourPartage } from "@/lib/server/partage-rapport";

function formulaire(entrees: Record<string, string>): FormData {
  const donnees = new FormData();
  for (const [cle, valeur] of Object.entries(entrees)) donnees.set(cle, valeur);
  return donnees;
}

describe("retour après création d'un partage de rapport", () => {
  it("conserve l'onglet, le mois, le comparateur et la zone", () => {
    const params = construireParametresRetourPartage(
      formulaire({
        onglet: "revenus",
        mois: "2026-11",
        comparer: "n-1",
        zone: "zone-1",
      }),
      "zone-1",
      "jeton",
    );

    expect(params.get("onglet")).toBe("revenus");
    expect(params.get("mois")).toBe("2026-11");
    expect(params.get("comparer")).toBe("n-1");
    expect(params.get("zone")).toBe("zone-1");
    expect(params.get("partage")).toBe("jeton");
    expect(params.has("/partager")).toBe(false);
    expect(params.toString()).toBe(
      "onglet=revenus&mois=2026-11&comparer=n-1&zone=zone-1&partage=jeton",
    );
  });

  it("conserve une période personnalisée et ses bornes", () => {
    const params = construireParametresRetourPartage(
      formulaire({
        onglet: "demande",
        periode: "personnalisee",
        debut: "2026-10-01",
        fin: "2026-12-31",
      }),
      null,
      "jeton",
    );

    expect(params.get("periode")).toBe("personnalisee");
    expect(params.get("debut")).toBe("2026-10-01");
    expect(params.get("fin")).toBe("2026-12-31");
    expect(params.has("zone")).toBe(false);
  });

  it("conserve un trimestre ou une année ancrés", () => {
    const trimestre = construireParametresRetourPartage(
      formulaire({ onglet: "performance", periode: "trimestre", ancre: "2026-10" }),
      null,
      "t1",
    );
    expect(trimestre.get("periode")).toBe("trimestre");
    expect(trimestre.get("ancre")).toBe("2026-10");

    const annee = construireParametresRetourPartage(
      formulaire({ onglet: "exploitation", periode: "annee", ancre: "2026" }),
      null,
      "t2",
    );
    expect(annee.get("periode")).toBe("annee");
    expect(annee.get("ancre")).toBe("2026");
  });

  it("ignore les valeurs forgées et le paramètre technique de l'action", () => {
    const params = construireParametresRetourPartage(
      formulaire({
        "/partager": "",
        onglet: "inconnu",
        periode: "annee",
        ancre: "2026-13",
        mois: "2026-99",
        comparer: "autre",
      }),
      null,
      "jeton",
    );

    expect(params.toString()).toBe("partage=jeton");
  });
});
