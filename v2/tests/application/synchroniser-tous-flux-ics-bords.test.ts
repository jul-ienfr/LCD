import { describe, expect, it } from "vitest";
import { SynchroniserTousFluxIcs } from "@/application/use-cases/synchroniser-tous-flux-ics";
import type { SynchroniserFluxIcs } from "@/application/use-cases/synchroniser-flux-ics";
import { EnregistrerFluxIcs } from "@/application/use-cases/enregistrer-flux-ics";
import { FluxIcsRepositoryMemoire } from "../helpers/flux-ics-repository-memoire";

/**
 * Synchronisation globale — cas limites (couverture 100 %, FR-030) : erreur
 * non-`Error` tronquée et bail perdu entre deux flux d'un même logement.
 */

const tenantId = "11111111-1111-4111-8111-111111111111";
const logementId = "22222222-aaaa-4bbb-8ccc-2222-4222-8222-222222222222";

const resultatVide = {
  total: 1,
  crees: 1,
  misAJour: 0,
  remplaces: 0,
  annules: 0,
  blocages: 0,
  deja: 0,
  conflits: 0,
  ignores: 0,
  conflitsDetails: [],
  lignes: [],
  nonModifie: false,
  ignore: false,
  suspect: false,
  statutHttp: 200,
  dureeMs: 1,
  message: "1 créée(s)",
};

async function flux() {
  const repo = new FluxIcsRepositoryMemoire();
  const enregistrer = new EnregistrerFluxIcs(repo);
  await enregistrer.executer({
    tenantId,
    logementId,
    libelle: "Airbnb",
    url: "https://www.airbnb.fr/calendar/ical/1.ics",
  });
  await enregistrer.executer({
    tenantId,
    logementId,
    libelle: "Booking",
    url: "https://ical.booking.com/v1/export?t=2",
  });
  return repo;
}

describe("SynchroniserTousFluxIcs — cas limites", () => {
  it("convertit une erreur non-Error en message tronqué", async () => {
    const repo = await flux();
    const faux = {
      async executer() {
        throw "panne brute";
      },
    } as unknown as SynchroniserFluxIcs;

    const resultat = await new SynchroniserTousFluxIcs(repo, faux).executer({
      force: true,
    });

    expect(resultat.erreurs).toBe(2);
    expect(resultat.details.every((d) => d.message === "panne brute")).toBe(true);
  });

  it("interrompt le groupe en cours quand le bail est perdu entre deux flux", async () => {
    const repo = await flux();
    let appels = 0;
    let perdre = false;
    const faux = {
      async executer() {
        appels += 1;
        // Après le premier flux traité, le bail est perdu : la boucle interne
        // doit s'arrêter avant le second flux du même logement.
        perdre = true;
        return resultatVide;
      },
    } as unknown as SynchroniserFluxIcs;

    const resultat = await new SynchroniserTousFluxIcs(repo, faux).executer({
      force: true,
      doitArreter: () => perdre,
    });

    expect(appels).toBe(1);
    expect(resultat.details).toHaveLength(1);
  });
});
