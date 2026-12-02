import { describe, expect, it } from "vitest";
import type { EvenementIcs } from "@/domain/ics";
import {
  calculerPlanReconciliationIcs,
  type EnregistrementCalendrier,
} from "@/domain/reconciliation-ics";

/**
 * Réconciliation ICS — cas limites (couverture 100 %, FR-030).
 *
 * Complète `reconciliation-ics.test.ts` : doublons de référence dans le flux,
 * annulations locales, adoption par référence, occupation partagée et
 * remplacement d'un blocage par une réservation.
 */

const FLUX = "flux-1";

function evenement(
  ref: string,
  debut: string,
  fin: string,
  options: Partial<EvenementIcs> = {},
): EvenementIcs {
  return {
    uid: ref,
    ref,
    type: "reservation",
    debut,
    fin,
    resume: "Reserved",
    description: null,
    clientNom: "Client OTA",
    voyageurs: 2,
    montantCentimes: 30_000,
    motif: null,
    ...options,
  };
}

function ligne(
  ref: string,
  debut: string,
  fin: string,
  options: Partial<EnregistrementCalendrier> = {},
): EnregistrementCalendrier {
  return {
    id: `id-${ref}`,
    ref,
    type: "reservation",
    debut,
    fin,
    source: "import-ics",
    fluxIcsId: FLUX,
    statut: "confirmee",
    clientNom: "Client OTA",
    voyageurs: 2,
    montantCentimes: 30_000,
    ...options,
  };
}

describe("réconciliation ICS — doublons et annulations", () => {
  it("compte comme ignoré un second événement de même référence", () => {
    const plan = calculerPlanReconciliationIcs({
      fluxIcsId: FLUX,
      evenements: [
        evenement("R1", "2027-01-01", "2027-01-03"),
        evenement("R1", "2027-01-05", "2027-01-07"),
      ],
      enregistrements: [],
    });
    expect(plan.ignores).toBe(1);
    expect(plan.creer).toHaveLength(1);
  });

  it("ne ressuscite pas une annulation locale d'un autre flux", () => {
    const plan = calculerPlanReconciliationIcs({
      fluxIcsId: FLUX,
      evenements: [evenement("R1", "2027-01-01", "2027-01-03")],
      enregistrements: [
        ligne("R1", "2027-01-01", "2027-01-03", { statut: "annulee" }),
      ],
    });
    // Ligne importée et annulée dans LCD : ni supprimée, ni réécrite.
    expect(plan.mettreAJour).toHaveLength(0);
    expect(plan.supprimer).toHaveLength(0);
    expect(plan.deja).toBe(1);
  });

  it("adopte une ligne importée sans flux mais de même référence", () => {
    const plan = calculerPlanReconciliationIcs({
      fluxIcsId: FLUX,
      evenements: [evenement("R1", "2027-01-01", "2027-01-03")],
      enregistrements: [
        ligne("R1", "2027-01-01", "2027-01-03", { fluxIcsId: null }),
      ],
    });
    // Contenu identique : la ligne est adoptée (mise à jour du rattachement).
    expect(plan.mettreAJour).toHaveLength(1);
    expect(plan.deja).toBe(1);
  });

  it("ne touche pas une ligne qui appartient à un autre flux", () => {
    const plan = calculerPlanReconciliationIcs({
      fluxIcsId: FLUX,
      evenements: [evenement("R1", "2027-02-01", "2027-02-03")],
      enregistrements: [
        ligne("R1", "2027-01-01", "2027-01-03", { fluxIcsId: "autre-flux" }),
      ],
    });
    expect(plan.deja).toBe(1);
    expect(plan.mettreAJour).toHaveLength(0);
    expect(plan.creer).toHaveLength(0);
  });
});

describe("réconciliation ICS — chevauchements", () => {
  it("refuse un événement qui chevauche une ligne non rattachée", () => {
    const plan = calculerPlanReconciliationIcs({
      fluxIcsId: FLUX,
      evenements: [evenement("R2", "2027-01-02", "2027-01-04")],
      enregistrements: [
        ligne("R1", "2027-01-01", "2027-01-03", { source: "direct" }),
      ],
    });
    expect(plan.creer).toHaveLength(0);
    expect(plan.conflits[0]?.avecRef).toBe("R1");
    expect(plan.conflits[0]?.message).toContain("Chevauche");
  });

  it("refuse deux propositions qui se chevauchent et libère leurs anciennes dates", () => {
    const plan = calculerPlanReconciliationIcs({
      fluxIcsId: FLUX,
      evenements: [
        evenement("R1", "2027-01-10", "2027-01-12"),
        evenement("R2", "2027-01-11", "2027-01-13"),
      ],
      enregistrements: [
        ligne("R1", "2027-01-01", "2027-01-02"),
        ligne("R2", "2027-03-01", "2027-03-02"),
      ],
    });
    expect(plan.conflits).toHaveLength(2);
    expect(plan.mettreAJour).toHaveLength(0);
  });

  it("rejette un déplacement refusé au second tour sans le traiter", () => {
    const plan = calculerPlanReconciliationIcs({
      fluxIcsId: FLUX,
      evenements: [
        // Aucun événement du flux ne porte ces dates : ce sont des conflits
        // entre propositions et occupations fixes qui se répondent.
        evenement("R2", "2027-02-10", "2027-02-12"),
      ],
      enregistrements: [
        // R2 est déplacé vers une plage qu'une ligne non rattachée occupe.
        ligne("R2", "2027-05-01", "2027-05-02"),
        ligne("X1", "2027-02-10", "2027-02-12", {
          source: "direct",
          ref: "X1",
          fluxIcsId: null,
        }),
      ],
    });
    // R2 est rejeté au premier tour, puis ignoré aux tours suivants.
    expect(plan.conflits.map((c) => c.ref)).toEqual(["R2"]);
    expect(plan.mettreAJour).toHaveLength(0);
  });

  it("remplace un blocage par une réservation de même référence", () => {
    const plan = calculerPlanReconciliationIcs({
      fluxIcsId: FLUX,
      evenements: [evenement("R1", "2027-04-01", "2027-04-03")],
      enregistrements: [
        ligne("R1", "2027-04-01", "2027-04-03", {
          type: "blocage",
          motif: "Not available",
          clientNom: null,
        }),
      ],
    });
    expect(plan.remplacer).toHaveLength(1);
    expect(plan.remplacer[0]?.evenement.type).toBe("reservation");
  });

  it("garde les lignes inchangées comme occupation fixe", () => {
    const plan = calculerPlanReconciliationIcs({
      fluxIcsId: FLUX,
      evenements: [
        evenement("R1", "2027-05-01", "2027-05-03"),
        evenement("R2", "2027-05-02", "2027-05-04"),
      ],
      enregistrements: [ligne("R1", "2027-05-01", "2027-05-03")],
    });
    // R1 est inchangé, R2 le chevauche : refusé.
    expect(plan.deja).toBe(1);
    expect(plan.creer).toHaveLength(0);
    expect(plan.conflits).toHaveLength(1);
  });

  it("ne supprime rien quand supprimerAbsents est faux", () => {
    const plan = calculerPlanReconciliationIcs({
      fluxIcsId: FLUX,
      evenements: [],
      enregistrements: [ligne("R1", "2027-06-01", "2027-06-03")],
      supprimerAbsents: false,
    });
    expect(plan.supprimer).toHaveLength(0);
  });
});

describe("réconciliation ICS — contenu", () => {
  it("compare un nom générique « Réservation OTA » à un client connu", () => {
    const plan = calculerPlanReconciliationIcs({
      fluxIcsId: FLUX,
      evenements: [evenement("R1", "2027-07-01", "2027-07-03")],
      enregistrements: [
        ligne("R1", "2027-07-01", "2027-07-03", { clientNom: "Réservation OTA" }),
      ],
    });
    // « Réservation OTA » vaut null côté enregistrement, mais le flux donne
    // « Client OTA » : le contenu diffère donc et la ligne est mise à jour.
    expect(plan.mettreAJour).toHaveLength(1);
  });

  it("accepte un flux sans client ni motif, comparés à null", () => {
    const plan = calculerPlanReconciliationIcs({
      fluxIcsId: FLUX,
      evenements: [
        evenement("R1", "2027-07-10", "2027-07-12", {
          clientNom: null,
          voyageurs: 0,
          montantCentimes: 0,
        }),
      ],
      enregistrements: [
        ligne("R1", "2027-07-10", "2027-07-12", {
          clientNom: null,
          voyageurs: 0,
          montantCentimes: 0,
        }),
      ],
    });
    expect(plan.deja).toBe(1);
  });

  it("compare le motif d'un blocage avec le résumé quand le motif manque", () => {
    const plan = calculerPlanReconciliationIcs({
      fluxIcsId: FLUX,
      evenements: [
        evenement("B1", "2027-07-20", "2027-07-22", {
          type: "blocage",
          clientNom: null,
          motif: null,
          resume: "Maintenance",
        }),
      ],
      enregistrements: [
        ligne("B1", "2027-07-20", "2027-07-22", {
          type: "blocage",
          clientNom: null,
          motif: "Maintenance",
        }),
      ],
    });
    expect(plan.deja).toBe(1);
  });

  it("compare un blocage sans motif à null quand le résumé est vide", () => {
    const plan = calculerPlanReconciliationIcs({
      fluxIcsId: FLUX,
      evenements: [
        evenement("B2", "2027-07-21", "2027-07-23", {
          type: "blocage",
          clientNom: null,
          motif: null,
          resume: "",
        }),
      ],
      enregistrements: [
        ligne("B2", "2027-07-21", "2027-07-23", {
          type: "blocage",
          clientNom: null,
          motif: null,
        }),
      ],
    });
    expect(plan.deja).toBe(1);
  });

  it("ordonne les créations par date de début", () => {
    const plan = calculerPlanReconciliationIcs({
      fluxIcsId: FLUX,
      evenements: [
        evenement("B", "2027-07-10", "2027-07-12"),
        evenement("A", "2027-07-01", "2027-07-03"),
        evenement("C", "2027-07-20", "2027-07-22"),
      ],
      enregistrements: [],
    });
    expect(plan.creer.map((e) => e.ref)).toEqual(["A", "B", "C"]);
  });

  it("compare un contenu identique sans champs client ni montant", () => {
    const plan = calculerPlanReconciliationIcs({
      fluxIcsId: FLUX,
      evenements: [
        evenement("R9", "2027-07-25", "2027-07-27", {
          clientNom: null,
          montantCentimes: 0,
          voyageurs: 0,
        }),
      ],
      enregistrements: [
        ligne("R9", "2027-07-25", "2027-07-27", {
          clientNom: null,
          montantCentimes: 0,
          voyageurs: 0,
        }),
      ],
    });
    expect(plan.deja).toBe(1);
  });

  it("compare des champs absents (undefined) à zéro", () => {
    const plan = calculerPlanReconciliationIcs({
      fluxIcsId: FLUX,
      evenements: [
        evenement("R7", "2027-07-26", "2027-07-28", {
          clientNom: null,
          montantCentimes: 0,
          voyageurs: 0,
        }),
      ],
      enregistrements: [
        {
          id: "id-R7",
          ref: "R7",
          type: "reservation",
          debut: "2027-07-26",
          fin: "2027-07-28",
          source: "import-ics",
          fluxIcsId: FLUX,
          statut: "confirmee",
          clientNom: null,
        },
      ],
    });
    // `voyageurs` et `montantCentimes` sont absents (undefined) côté ligne :
    // le repli à 0 les rend équivalents au flux.
    expect(plan.deja).toBe(1);
  });

  it("distingue une fin différente d'un début identique", () => {
    const plan = calculerPlanReconciliationIcs({
      fluxIcsId: FLUX,
      evenements: [evenement("R8", "2027-07-28", "2027-07-31")],
      enregistrements: [ligne("R8", "2027-07-28", "2027-07-30")],
    });
    expect(plan.mettreAJour).toHaveLength(1);
  });

  it("signale tous les événements qui se chevauchent, y compris B", () => {
    const plan = calculerPlanReconciliationIcs({
      fluxIcsId: FLUX,
      evenements: [
        evenement("B", "2027-07-01", "2027-07-05"),
        evenement("A", "2027-07-01", "2027-07-03"),
        evenement("C", "2027-07-01", "2027-07-03"),
      ],
      enregistrements: [],
    });
    // B chevauche A et C ; A et C se chevauchent : les trois sont refusés.
    expect(plan.conflits.map((c) => c.ref).sort()).toEqual(["A", "B", "C"]);
    expect(plan.creer).toHaveLength(0);
  });

  it("détecte un écart de montant, de voyageurs ou de motif", () => {
    const montant = calculerPlanReconciliationIcs({
      fluxIcsId: FLUX,
      evenements: [evenement("R1", "2027-08-01", "2027-08-03")],
      enregistrements: [
        ligne("R1", "2027-08-01", "2027-08-03", { montantCentimes: 1 }),
      ],
    });
    expect(montant.mettreAJour).toHaveLength(1);

    const voyageurs = calculerPlanReconciliationIcs({
      fluxIcsId: FLUX,
      evenements: [evenement("R1", "2027-08-01", "2027-08-03")],
      enregistrements: [
        ligne("R1", "2027-08-01", "2027-08-03", { voyageurs: 5 }),
      ],
    });
    expect(voyageurs.mettreAJour).toHaveLength(1);

    const motif = calculerPlanReconciliationIcs({
      fluxIcsId: FLUX,
      evenements: [
        evenement("B1", "2027-09-01", "2027-09-03", {
          type: "blocage",
          clientNom: null,
          motif: "Travaux",
        }),
      ],
      enregistrements: [
        ligne("B1", "2027-09-01", "2027-09-03", {
          type: "blocage",
          clientNom: null,
          motif: "Autre",
        }),
      ],
    });
    expect(motif.mettreAJour).toHaveLength(1);
  });

  it("choisit une ligne de même type parmi plusieurs candidats", () => {
    const plan = calculerPlanReconciliationIcs({
      fluxIcsId: FLUX,
      evenements: [evenement("R1", "2027-10-01", "2027-10-03")],
      enregistrements: [
        ligne("R1", "2027-10-01", "2027-10-03", {
          id: "blocage-1",
          type: "blocage",
          clientNom: null,
          motif: "Not available",
        }),
        ligne("R1", "2027-10-01", "2027-10-03", { id: "resa-1" }),
      ],
    });
    // La réservation existante est préférée au blocage de même référence.
    expect(plan.deja).toBe(1);
    expect(plan.remplacer).toHaveLength(0);
  });
});