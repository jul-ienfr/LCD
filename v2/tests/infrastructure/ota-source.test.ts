import { describe, expect, it } from "vitest";
import {
  creerOtaSource,
  nuits,
  sejoursDepuisIcs,
} from "@/infrastructure/adapters/ota-source";
import type {
  RecuperateurIcs,
  ReponseIcs,
} from "@/application/ports/flux-ics-repository";
import { refDepuisUid } from "@/domain/ics";

/**
 * Adapter OTA/ICS : le seul canal OTA ouvert sans contrat partenaire.
 * Aucun réseau ici : le récupérateur est injecté.
 */

const CALENDRIER = `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//LCD//Test//FR
BEGIN:VEVENT
UID:resa-001@airbnb
SUMMARY:Reserved - Jean Dupont
DTSTART;VALUE=DATE:20260710
DTEND;VALUE=DATE:20260715
DESCRIPTION:Reservation 4 personnes
END:VEVENT
BEGIN:VEVENT
UID:blocage-001@airbnb
SUMMARY:Not available
DTSTART;VALUE=DATE:20260720
DTEND;VALUE=DATE:20260722
END:VEVENT
BEGIN:VEVENT
UID:resa-hors-fenetre@airbnb
SUMMARY:Reserved
DTSTART;VALUE=DATE:20270101
DTEND;VALUE=DATE:20270105
END:VEVENT
END:VCALENDAR
`;

function reponse(texte: string | null, nonModifie = false): ReponseIcs {
  return {
    nonModifie,
    texte,
    etag: null,
    derniereModification: null,
    statutHttp: nonModifie ? 304 : 200,
  };
}

function recuperateur(parUrl: Record<string, ReponseIcs>): RecuperateurIcs & {
  appels: string[];
} {
  const appels: string[] = [];
  return {
    appels,
    async recuperer(url) {
      appels.push(url);
      const valeur = parUrl[url];
      if (!valeur) throw new Error(`URL inattendue : ${url}`);
      return valeur;
    },
  };
}

describe("adapter OTA/ICS", () => {
  it("convertit les réservations du flux en séjours, sans les blocages", () => {
    const sejours = sejoursDepuisIcs(
      CALENDRIER,
      "studio-nice",
      new Date("2026-07-01T00:00:00Z"),
      new Date("2026-08-01T00:00:00Z"),
    );
    expect(sejours).toHaveLength(1);
    expect(sejours[0]).toMatchObject({
      logementCode: "studio-nice",
      debut: "2026-07-10",
      fin: "2026-07-15",
      source: "ics",
    });
    // Le blocage du 20 au 22 n'est jamais une réservation.
    expect(sejours.map((s) => s.debut)).not.toContain("2026-07-20");
    expect(nuits(sejours[0]!)).toBe(5);
  });

  it("borne la lecture à la fenêtre demandée", () => {
    const sejours = sejoursDepuisIcs(
      CALENDRIER,
      "studio-nice",
      new Date("2026-12-01T00:00:00Z"),
      new Date("2027-02-01T00:00:00Z"),
    );
    // La référence est dérivée de l'UID OTA (stable et courte).
    expect(sejours).toHaveLength(1);
    expect(sejours[0]!.ref).toBe(refDepuisUid("resa-hors-fenetre@airbnb"));
    expect(sejours[0]!.debut).toBe("2027-01-01");
  });

  it("lit plusieurs logements et trie par date de début", () => {
    const recup = recuperateur({
      "https://ota.test/a.ics": reponse(CALENDRIER),
      "https://ota.test/b.ics": reponse(CALENDRIER),
    });
    const source = creerOtaSource({
      flux: {
        "studio-nice": "https://ota.test/a.ics",
        "loft-lyon": "https://ota.test/b.ics",
      },
      recuperateur: recup,
    });
    return source
      .lireSejours(
        new Date("2026-07-01T00:00:00Z"),
        new Date("2026-08-01T00:00:00Z"),
      )
      .then((sejours) => {
        expect(recup.appels).toHaveLength(2);
        expect(sejours).toHaveLength(2);
        expect(new Set(sejours.map((s) => s.logementCode))).toEqual(
          new Set(["studio-nice", "loft-lyon"]),
        );
        expect(sejours[0]!.debut <= sejours[1]!.debut).toBe(true);
      });
  });

  it("ignore un flux non modifié (304) sans inventer de séjour", async () => {
    const source = creerOtaSource({
      flux: { "studio-nice": "https://ota.test/a.ics" },
      recuperateur: recuperateur({
        "https://ota.test/a.ics": reponse(null, true),
      }),
    });
    await expect(
      source.lireSejours(
        new Date("2026-07-01T00:00:00Z"),
        new Date("2026-08-01T00:00:00Z"),
      ),
    ).resolves.toEqual([]);
  });

  it("refuse un contenu qui n'est pas un calendrier", async () => {
    const source = creerOtaSource({
      flux: { "studio-nice": "https://ota.test/a.ics" },
      recuperateur: recuperateur({
        "https://ota.test/a.ics": reponse("<html>maintenance</html>"),
      }),
    });
    await expect(
      source.lireSejours(
        new Date("2026-07-01T00:00:00Z"),
        new Date("2026-08-01T00:00:00Z"),
      ),
    ).rejects.toThrow(/VCALENDAR/u);
  });

  it("refuse une fenêtre inversée ou illisible", async () => {
    const source = creerOtaSource({
      flux: {},
      recuperateur: recuperateur({}),
    });
    await expect(
      source.lireSejours(
        new Date("2026-08-01T00:00:00Z"),
        new Date("2026-07-01T00:00:00Z"),
      ),
    ).rejects.toThrow(/début après la fin/u);
    await expect(
      source.lireSejours(new Date("nope"), new Date("2026-07-01T00:00:00Z")),
    ).rejects.toThrow(/dates illisibles/u);
  });
});
