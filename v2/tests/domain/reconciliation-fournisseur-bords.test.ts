import { describe, expect, it } from "vitest";
import {
  reconcilierReservationsFournisseur,
  statutLocalDepuisExterne,
} from "@/domain/reconciliation-fournisseur";

/**
 * Réconciliation fournisseur — branches de bord (couverture 100 %).
 */
const base = {
  code: "beds24",
  logementId: "logement-1",
  externalPropertyId: "prop-1",
  externalRoomTypeId: "room-1",
  depuis: "2026-12-01",
  jusqua: "2026-12-31",
};

describe("reconciliation-fournisseur : bords", () => {
  it("mappe les trois statuts externes vers les statuts locaux", () => {
    expect(statutLocalDepuisExterne("annulee")).toBe("annulee");
    expect(statutLocalDepuisExterne("en_attente")).toBe("brouillon");
    expect(statutLocalDepuisExterne("confirmee")).toBe("confirmee");
  });

  it("ne signale qu'une fois un écart partagé entre deux externes", () => {
    // Deux réservations externes partagent la même référence : la seconde
    // tentative d'ajout est ignorée par le garde-fou anti-doublon.
    const resultat = reconcilierReservationsFournisseur({
      ...base,
      externes: [
        {
          externalId: "EXT-1",
          ref: "fournisseur:beds24:EXT-1",
          externalPropertyId: "prop-1",
          externalRoomTypeId: "room-1",
          reference: "BK-1",
          arrivee: "2026-12-01",
          depart: "2026-12-05",
          statut: "confirmee",
        },
        {
          externalId: "EXT-2",
          ref: "fournisseur:beds24:EXT-1",
          externalPropertyId: "prop-1",
          externalRoomTypeId: "room-1",
          reference: "BK-2",
          arrivee: "2026-12-10",
          depart: "2026-12-12",
          statut: "confirmee",
        },
      ],
      locales: [],
    });
    expect(resultat.ecarts).toHaveLength(1);
    expect(resultat.manquantes).toBe(1);
  });

  it("accepte une chambre externe non précisée quand le filtre de chambre est absent", () => {
    const resultat = reconcilierReservationsFournisseur({
      ...base,
      externalRoomTypeId: null,
      externes: [
        {
          externalId: "EXT-1",
          ref: "fournisseur:beds24:EXT-1",
          externalPropertyId: "prop-1",
          externalRoomTypeId: null,
          reference: "BK-1",
          arrivee: "2026-12-01",
          depart: "2026-12-05",
          statut: "confirmee",
        },
      ],
      locales: [],
    });
    expect(resultat.totalExternes).toBe(1);
  });

  it("accepte une réservation externe sans type de chambre quand le filtre existe", () => {
    const resultat = reconcilierReservationsFournisseur({
      ...base,
      externes: [
        {
          externalId: "EXT-1",
          ref: "fournisseur:beds24:EXT-1",
          externalPropertyId: "prop-1",
          externalRoomTypeId: null,
          reference: "BK-1",
          arrivee: "2026-12-01",
          depart: "2026-12-05",
          statut: "confirmee",
        },
      ],
      locales: [],
    });
    expect(resultat.totalExternes).toBe(1);
    expect(resultat.manquantes).toBe(1);
  });
});
