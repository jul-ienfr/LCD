import { describe, expect, it } from "vitest";
import { EnregistrerFluxIcs } from "@/application/use-cases/enregistrer-flux-ics";
import { FluxIcsRepositoryMemoire } from "../helpers/flux-ics-repository-memoire";

const tenantId = "11111111-1111-4111-8111-111111111111";
const logementId = "22222222-2222-4222-8222-222222222222";

describe("EnregistrerFluxIcs — bords", () => {
  it("refuse un libellé invalide", async () => {
    await expect(
      new EnregistrerFluxIcs(new FluxIcsRepositoryMemoire()).executer({
        tenantId,
        logementId,
        libelle: " ",
        url: "https://www.airbnb.fr/calendar/ical/123.ics",
      }),
    ).rejects.toMatchObject({ code: "FLUX_ICS_INVALIDE" });
  });

  it("refuse un intervalle hors bornes", async () => {
    await expect(
      new EnregistrerFluxIcs(new FluxIcsRepositoryMemoire()).executer({
        tenantId,
        logementId,
        libelle: "Airbnb",
        url: "https://www.airbnb.fr/calendar/ical/123.ics",
        intervalleMinutes: 0,
      }),
    ).rejects.toMatchObject({ code: "FLUX_ICS_INVALIDE" });
  });
});
