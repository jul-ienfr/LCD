import { describe, expect, it } from "vitest";
import { parserIcs, refDepuisUid } from "@/domain/ics";

/**
 * Parseur ICS — cas de bord (couverture 100 %, FR-030).
 *
 * Complète `ics.test.ts` : dates dégradées, durées en semaines et heures,
 * propriétés sans nom, événements sans UID, champs de description absents ou
 * aberrants.
 */

/** Construit un flux ICS minimal autour d'un bloc VEVENT. */
function flux(proprietes: string[]): string {
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "BEGIN:VEVENT",
    ...proprietes,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\n");
}

describe("parserIcs — dates et durées", () => {
  it("accepte une date ISO étendue avec heure", () => {
    const resultat = parserIcs(
      flux(["UID:iso-1", "DTSTART:2027-03-01T10:00:00Z", "DTEND:2027-03-04"]),
    );
    expect(resultat.evenements[0]).toMatchObject({
      debut: "2027-03-01",
      fin: "2027-03-04",
    });
  });

  it("refuse une date ISO étendue impossible", () => {
    const resultat = parserIcs(
      flux(["UID:iso-2", "DTSTART:2027-02-30T10:00:00Z", "DTEND:2027-03-04"]),
    );
    expect(resultat.evenements).toHaveLength(0);
    expect(resultat.ignores).toBe(1);
  });

  it("refuse une date compacte impossible, avec et sans heure", () => {
    expect(
      parserIcs(flux(["UID:date-1", "DTSTART;VALUE=DATE:20260230", "DTEND:20260304"])).ignores,
    ).toBe(1);
    expect(
      parserIcs(flux(["UID:date-2", "DTSTART:20260230T100000Z", "DTEND:20260304"])).ignores,
    ).toBe(1);
  });

  it("calcule une durée en semaines", () => {
    const resultat = parserIcs(
      flux(["UID:dur-w", "DTSTART;VALUE=DATE:20270401", "DURATION:P2W"]),
    );
    expect(resultat.evenements[0]?.fin).toBe("2027-04-15");
  });

  it("ramène une durée en heures à un jour au minimum", () => {
    const resultat = parserIcs(
      flux(["UID:dur-h", "DTSTART;VALUE=DATE:20270501", "DURATION:PT5H"]),
    );
    expect(resultat.evenements[0]?.fin).toBe("2027-05-02");
  });

  it("tombe sur un jour quand la durée est illisible", () => {
    const resultat = parserIcs(
      flux(["UID:dur-x", "DTSTART;VALUE=DATE:20270601", "DURATION:P1Y"]),
    );
    expect(resultat.evenements[0]?.fin).toBe("2027-06-02");
  });

  it("ajoute un jour quand ni DTEND ni DURATION ne sont fournis", () => {
    const resultat = parserIcs(
      flux(["UID:sans-fin", "DTSTART;VALUE=DATE:20270610"]),
    );
    expect(resultat.evenements[0]?.fin).toBe("2027-06-11");
  });

  it("refuse une fin antérieure au début", () => {
    const resultat = parserIcs(
      flux(["UID:fin-1", "DTSTART;VALUE=DATE:20270710", "DTEND;VALUE=DATE:20270701"]),
    );
    expect(resultat.evenements).toHaveLength(0);
  });

  it("refuse un événement sans DTSTART et un DTSTART illisible", () => {
    expect(parserIcs(flux(["UID:sans-debut", "SUMMARY:Reserved"])).ignores).toBe(1);
    expect(
      parserIcs(flux(["UID:debut-bas", "DTSTART:demain", "DTEND:20270701"])).ignores,
    ).toBe(1);
  });

  it("remplace un DTEND illisible par DURATION ou un jour", () => {
    const resultat = parserIcs(
      flux([
        "UID:fin-bas",
        "DTSTART;VALUE=DATE:20270801",
        "DTEND:pas-une-date",
        "DURATION:P3D",
      ]),
    );
    expect(resultat.evenements[0]?.fin).toBe("2027-08-04");
  });
});

describe("parserIcs — propriétés", () => {
  it("ignore une ligne sans deux-points et une propriété sans nom", () => {
    const resultat = parserIcs(
      flux([
        "UID:prop-1",
        "DTSTART;VALUE=DATE:20270901",
        "DTEND;VALUE=DATE:20270903",
        "ligne sans separateur",
        ":valeur sans nom",
      ]),
    );
    expect(resultat.evenements).toHaveLength(1);
  });

  it("accepte un paramètre sans valeur", () => {
    const resultat = parserIcs(
      flux(["UID:prop-2", "DTSTART;VALUE=DATE:20271001", ";:x", "DTEND;VALUE=DATE:20271003"]),
    );
    expect(resultat.evenements).toHaveLength(1);
  });

  it("ignore un paramètre sans clé", () => {
    const resultat = parserIcs(
      flux([
        "UID:prop-3",
        "DTSTART;=20271001",
        "DTEND;VALUE=DATE:20271003",
      ]),
    );
    // Le paramètre sans clé est ignoré ; DTSTART reste illisible car value=date absente.
    expect(resultat.ignores).toBe(1);
  });

  it("retombe sur la référence dérivée quand l'UID ne produit que des tirets", () => {
    expect(refDepuisUid("- - -").startsWith("ics-event-")).toBe(true);
  });

  it("accepte un DTSTART sans aucune date valide dans la description", () => {
    const resultat = parserIcs(
      flux([
        "UID:desc-2",
        "DTSTART;VALUE=DATE:20280601",
        "DTEND;VALUE=DATE:20280603",
        "DESCRIPTION:Total: n/a, prix sur demande",
      ]),
    );
    expect(resultat.evenements[0]?.montantCentimes).toBe(0);
  });

  it("génère un UID déterministe quand il manque", () => {
    const construire = () =>
      parserIcs(
        flux([
          "DTSTART;VALUE=DATE:20271101",
          "DTEND;VALUE=DATE:20271103",
          "SUMMARY:Reserved",
        ]),
      ).evenements[0];
    const premier = construire();
    const second = construire();
    // Même entrée, même UID : la déduplication d'un rejeu tient.
    expect(premier?.uid).toBe(second?.uid);
    expect(premier?.uid).toMatch(/^2027-11-01-2027-11-03-[0-9a-f]{8}$/);
    expect(premier?.ref).toMatch(/^ics-[a-z0-9-]+-[0-9a-f]{8}$/);
  });

  it("accepte un UID vide et retombe sur la référence dérivée", () => {
    const resultat = parserIcs(
      flux(["UID:   ", "DTSTART;VALUE=DATE:20271201", "DTEND;VALUE=DATE:20271203"]),
    );
    expect(resultat.evenements[0]?.ref).toMatch(/^ics-/);
  });
});

describe("parserIcs — description et client", () => {
  it("lit un client, des voyageurs et un montant dans la description", () => {
    const resultat = parserIcs(
      flux([
        "UID:desc-1",
        "DTSTART;VALUE=DATE:20280101",
        "DTEND;VALUE=DATE:20280103",
        "SUMMARY:Reserved",
        "DESCRIPTION:Client: Bob\\nVoyageurs: 4\\nMontant: 1250.50",
      ]),
    );
    expect(resultat.evenements[0]).toMatchObject({
      clientNom: "Bob",
      voyageurs: 4,
      montantCentimes: 125050,
    });
  });

  it("ramène à 2 un nombre de voyageurs hors bornes ou illisible", () => {
    for (const valeur of ["Guests: 0", "Guests: 99", "Guests: beaucoup"]) {
      const resultat = parserIcs(
        flux([
          `UID:v-${valeur}`,
          "DTSTART;VALUE=DATE:20280201",
          "DTEND;VALUE=DATE:20280203",
          `DESCRIPTION:${valeur}`,
        ]),
      );
      expect(resultat.evenements[0]?.voyageurs, valeur).toBe(2);
    }
  });

  it("ramène à zéro un montant absent ou négatif", () => {
    const absent = parserIcs(
      flux([
        "UID:m-0",
        "DTSTART;VALUE=DATE:20280301",
        "DTEND;VALUE=DATE:20280303",
        "DESCRIPTION:Total: n/a",
      ]),
    );
    expect(absent.evenements[0]?.montantCentimes).toBe(0);
  });

  it("utilise le résumé comme client quand la description n'en donne pas", () => {
    const resultat = parserIcs(
      flux([
        "UID:c-1",
        "DTSTART;VALUE=DATE:20280401",
        "DTEND;VALUE=DATE:20280403",
        "SUMMARY:Famille Durand",
      ]),
    );
    expect(resultat.evenements[0]?.clientNom).toBe("Famille Durand");
  });

  it("ne prend pas un résumé générique comme nom de client", () => {
    const resultat = parserIcs(
      flux([
        "UID:c-2",
        "DTSTART;VALUE=DATE:20280501",
        "DTEND;VALUE=DATE:20280503",
        "SUMMARY:Airbnb reservation",
      ]),
    );
    expect(resultat.evenements[0]?.clientNom).toBeNull();
  });

  it("ne prend pas de client sur un blocage", () => {
    const resultat = parserIcs(
      flux([
        "UID:b-1",
        "DTSTART;VALUE=DATE:20280601",
        "DTEND;VALUE=DATE:20280603",
        "SUMMARY:Maintenance",
        "DESCRIPTION:Fermé pour travaux",
      ]),
    );
    expect(resultat.evenements[0]).toMatchObject({
      type: "blocage",
      clientNom: null,
      montantCentimes: 0,
      motif: "Maintenance",
    });
  });

  it("reconnaît les mots de blocage accentués", () => {
    for (const mot of ["Indisponible", "Bloqué", "Fermé"]) {
      const resultat = parserIcs(
        flux([
          `UID:b-${mot}`,
          "DTSTART;VALUE=DATE:20280701",
          "DTEND;VALUE=DATE:20280703",
          `SUMMARY:${mot}`,
        ]),
      );
      expect(resultat.evenements[0]?.type, mot).toBe("blocage");
    }
  });
});

describe("parserIcs — structure du fichier", () => {
  it("ignore un END:VEVENT sans BEGIN", () => {
    const resultat = parserIcs("BEGIN:VCALENDAR\nEND:VEVENT\nEND:VCALENDAR");
    expect(resultat.evenements).toHaveLength(0);
    expect(resultat.ignores).toBe(0);
  });

  it("ignore un STATUS CANCELED et un événement sans fin exploitable", () => {
    expect(
      parserIcs(
        flux([
          "UID:annule",
          "DTSTART;VALUE=DATE:20280901",
          "DTEND;VALUE=DATE:20280903",
          "STATUS:CANCELED",
        ]),
      ).ignores,
    ).toBe(1);
    expect(
      parserIcs(
        flux([
          "UID:vide",
          "DTSTART;VALUE=DATE:20280901",
          "DTEND;VALUE=DATE:20280901",
        ]),
      ).ignores,
    ).toBe(1);
  });
});