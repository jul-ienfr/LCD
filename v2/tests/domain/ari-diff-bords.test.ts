import { describe, expect, it } from "vitest";
import {
  disponibilitesDifferentes,
  restrictionsDifferentes,
  tarifsDifferents,
} from "@/domain/ari-diff";

/**
 * Diff ARI — cas de bord (couverture 100 %, FR-030).
 */

describe("diff ARI — clés sans chambre ni plan", () => {
  it("traite un identifiant de chambre absent comme une chaîne vide", () => {
    const desiree = {
      externalPropertyId: "prop",
      externalRoomTypeId: null,
      date: "2027-02-01",
      disponible: false,
    };
    const distante = {
      externalPropertyId: "prop",
      externalRoomTypeId: undefined,
      date: "2027-02-01",
      disponible: true,
    };
    expect(disponibilitesDifferentes([desiree], [distante])).toEqual([
      desiree,
    ]);
  });

  it("distingue deux plans tarifaires sur la même date", () => {
    const desirees = [
      {
        externalPropertyId: "prop",
        externalRoomTypeId: null,
        externalRatePlanId: "plan-a",
        date: "2027-02-02",
        prixCentimes: 10_000,
        devise: "EUR",
      },
      {
        externalPropertyId: "prop",
        externalRoomTypeId: null,
        externalRatePlanId: "plan-b",
        date: "2027-02-02",
        prixCentimes: 10_000,
        devise: "EUR",
      },
    ];
    const distants = [
      {
        externalPropertyId: "prop",
        externalRoomTypeId: null,
        externalRatePlanId: "plan-a",
        date: "2027-02-02",
        prixCentimes: 10_000,
        devise: "EUR",
      },
    ];
    expect(tarifsDifferents(desirees, distants)).toEqual([desirees[1]]);
  });

  it("compare une restriction sans plan avec une restriction de plan", () => {
    const desiree = {
      externalPropertyId: "prop",
      externalRoomTypeId: null,
      date: "2027-02-03",
      sejourMin: 1,
    };
    const distante = {
      externalPropertyId: "prop",
      externalRoomTypeId: null,
      externalRatePlanId: "plan-a",
      date: "2027-02-03",
      sejourMin: 1,
    };
    expect(restrictionsDifferentes([desiree], [distante])).toEqual([desiree]);
    expect(restrictionsDifferentes([desiree], [desiree])).toEqual([]);
  });
});
