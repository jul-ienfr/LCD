import { describe, expect, it } from "vitest";
import { ImporterIcs } from "@/application/use-cases/importer-ics";
import { ImportIcsRepositoryMemoire } from "../helpers/import-ics-repository-memoire";

/**
 * Import ICS — cas limites (couverture 100 %, FR-030) : remplacement d'un
 * blocage par une réservation (compte les deux natures) et événement ignoré.
 */

const tenantId = "11111111-1111-4111-8111-111111111111";
const logementId = "22222222-aaaa-4bbb-8ccc-2222-4222-8222-222222222222";
const fluxIcsId = "33333333-aaaa-4bbb-8ccc-3333-4333-8333-333333333333";

function calendrier(corps: string): string {
  return `BEGIN:VCALENDAR\n${corps}END:VCALENDAR\n`;
}

function vevent(uid: string, debut: string, fin: string, resume: string): string {
  return [
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTART;VALUE=DATE:${debut}`,
    `DTEND;VALUE=DATE:${fin}`,
    `SUMMARY:${resume}`,
    "END:VEVENT",
  ].join("\n") + "\n";
}

describe("ImporterIcs — cas limites", () => {
  it("remplace un blocage par une réservation du même UID", async () => {
    const repo = new ImportIcsRepositoryMemoire();
    const importer = new ImporterIcs(repo);

    await importer.executer({
      tenantId,
      logementId,
      fluxIcsId,
      ics: calendrier(vevent("uid-remplace", "20261220", "20261223", "Airbnb (Not available)")),
    });

    const resultat = await importer.executer({
      tenantId,
      logementId,
      fluxIcsId,
      ics: calendrier(vevent("uid-remplace", "20261220", "20261223", "Reserved")),
    });

    expect(resultat.remplaces).toBe(1);
    expect(resultat.blocages).toBe(0);
    expect(resultat.crees).toBe(0);
    const ligne = repo.lister(tenantId, logementId)[0];
    expect(ligne?.type).toBe("reservation");
    expect(resultat.lignes.some((l) => l.resultat === "remplace")).toBe(true);
  });

  it("compte en blocages un remplacement vers un blocage", async () => {
    const repo = new ImportIcsRepositoryMemoire();
    const importer = new ImporterIcs(repo);

    await importer.executer({
      tenantId,
      logementId,
      fluxIcsId,
      ics: calendrier(vevent("uid-bloc", "20270101", "20270104", "Reserved")),
    });

    const resultat = await importer.executer({
      tenantId,
      logementId,
      fluxIcsId,
      ics: calendrier(vevent("uid-bloc", "20270101", "20270104", "Airbnb (Not available)")),
    });

    expect(resultat.remplaces).toBe(1);
    expect(resultat.blocages).toBe(1);
  });

  it("compte un événement sans date comme ignoré", async () => {
    const repo = new ImportIcsRepositoryMemoire();
    const importer = new ImporterIcs(repo);

    const resultat = await importer.executer({
      tenantId,
      logementId,
      fluxIcsId,
      ics: calendrier("BEGIN:VEVENT\nUID:sans-date\nSUMMARY:Cassé\nEND:VEVENT\n"),
    });

    expect(resultat.total).toBe(0);
    expect(resultat.ignores).toBe(1);
  });
});
