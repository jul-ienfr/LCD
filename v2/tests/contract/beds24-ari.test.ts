/**
 * T113 — Contrat de l'adaptateur Beds24, volet ARI (disponibilités, tarifs,
 * restrictions).
 *
 * Deux niveaux, comme les autres contrats fournisseurs :
 *
 * 1. **contrat de forme**, toujours exécuté : les lectures distantes
 *    (`lireDisponibilites`, `lireTarifs`, `lireRestrictions`) doivent accepter
 *    le payload réel de `inventory/rooms/calendar`, et les écritures doivent
 *    produire le corps attendu par Beds24 (`[{ roomId, calendar: [...] }]`),
 *    découpé par lots de 100 jours au plus. Aucun réseau : `fetch` est simulé.
 *
 * 2. **contrat sandbox**, opt-in : sans `SANDBOX_TESTS=1` et les identifiants
 *    d'un compte sandbox, le test réel est sauté, jamais exécuté par défaut.
 *    Il vérifie la lecture d'une fenêtre de trois jours, une fermeture puis
 *    une réouverture d'une date, et la relecture de l'état poussé.
 *
 * Activation : `SANDBOX_TESTS=1`, `BEDS24_API_TOKEN` (ou
 * `BEDS24_REFRESH_TOKEN`), `BEDS24_PROPERTY_ID`, `BEDS24_ROOM_ID`.
 * Procédure : `docs/runbooks/debloquer-gates-externes.md` § 1.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ErreurMetier } from "@/domain/erreurs";
import { evaluerSandbox } from "./harnais";

const fetchMock = vi.fn<typeof fetch>();

function reponseJson(donnees: unknown, statut = 200): Response {
  return new Response(JSON.stringify(donnees), {
    status: statut,
    headers: { "content-type": "application/json" },
  });
}

function entetes(init: RequestInit | undefined): Headers {
  return new Headers(init?.headers);
}

/** Payload réel de Beds24 : calendrier par chambre, une ligne par jour. */
const CALENDRIER = {
  success: true,
  data: [
    {
      roomId: 20,
      date: "2026-12-24",
      numAvail: 1,
      price1: 150,
      minStay: 2,
      maxStay: 10,
    },
    { roomId: 20, date: "2026-12-25", numAvail: 0, price1: 180, minStay: 3 },
    {
      roomId: 20,
      date: "2026-12-26",
      numAvail: 1,
      price1: 0,
      override: "noCheckInOrCheckOut",
    },
    // Bruit : ligne sans chambre ou date illisible, doit être écartée.
    { roomId: undefined, date: "2026-12-27", numAvail: 1 },
    { roomId: 20, date: "pas-une-date", numAvail: 1 },
  ],
};

const sandbox = evaluerSandbox([
  "BEDS24_API_TOKEN",
  "BEDS24_PROPERTY_ID",
  "BEDS24_ROOM_ID",
]);

beforeEach(() => {
  vi.resetModules();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

async function adaptateurAvecJeton() {
  vi.stubEnv("BEDS24_API_TOKEN", "beds24-token");
  vi.stubEnv("BEDS24_API_BASE", "https://beds24.test/v2");
  vi.stubEnv("BEDS24_WEBHOOK_SECRET", "beds24-webhook");
  const { Beds24Fournisseur } = await import(
    "@/infrastructure/adapters/fournisseurs/beds24"
  );
  return new Beds24Fournisseur();
}

describe("Beds24 — contrat ARI (T113)", () => {
  describe("contrat de forme, toujours exécuté", () => {
    it("lit les disponibilités du calendrier distant et écarte le bruit", async () => {
      fetchMock.mockResolvedValue(reponseJson(CALENDRIER));
      const fournisseur = await adaptateurAvecJeton();

      const lignes = await fournisseur.lireDisponibilites(
        "2026-12-24",
        "2026-12-26",
        "10",
      );

      expect(lignes).toEqual([
        {
          externalPropertyId: "10",
          externalRoomTypeId: "20",
          date: "2026-12-24",
          disponible: true,
        },
        {
          externalPropertyId: "10",
          externalRoomTypeId: "20",
          date: "2026-12-25",
          disponible: false,
        },
        {
          externalPropertyId: "10",
          externalRoomTypeId: "20",
          date: "2026-12-26",
          disponible: true,
        },
      ]);

      const [url, init] = fetchMock.mock.calls[0] ?? [];
      const requete = new URL(String(url));
      expect(requete.pathname).toBe("/v2/inventory/rooms/calendar");
      expect(requete.searchParams.get("startDate")).toBe("2026-12-24");
      expect(requete.searchParams.get("endDate")).toBe("2026-12-26");
      expect(requete.searchParams.get("includePrices")).toBe("true");
      expect(requete.searchParams.get("propertyId")).toBe("10");
      expect(entetes(init).get("token")).toBe("beds24-token");
    });

    it("lit les tarifs et ignore un prix nul ou absent", async () => {
      fetchMock.mockResolvedValue(reponseJson(CALENDRIER));
      const fournisseur = await adaptateurAvecJeton();

      const tarifs = await fournisseur.lireTarifs(
        "2026-12-24",
        "2026-12-26",
        "10",
      );

      expect(tarifs).toEqual([
        {
          externalPropertyId: "10",
          externalRoomTypeId: "20",
          date: "2026-12-24",
          prixCentimes: 15_000,
          devise: "EUR",
        },
        {
          externalPropertyId: "10",
          externalRoomTypeId: "20",
          date: "2026-12-25",
          prixCentimes: 18_000,
          devise: "EUR",
        },
      ]);
    });

    it("lit les restrictions : séjour min/max et arrivée ou départ interdits", async () => {
      fetchMock.mockResolvedValue(reponseJson(CALENDRIER));
      const fournisseur = await adaptateurAvecJeton();

      const restrictions = await fournisseur.lireRestrictions(
        "2026-12-24",
        "2026-12-26",
        "10",
      );

      expect(restrictions[0]).toMatchObject({ sejourMin: 2, sejourMax: 10 });
      expect(restrictions[1]).toMatchObject({ sejourMin: 3 });
      expect(restrictions[1]?.sejourMax).toBeUndefined();
      expect(restrictions[2]).toMatchObject({
        arriveeAutorisee: false,
        departAutorisee: false,
      });
    });

    it("pousse une indisponibilité au format calendrier Beds24", async () => {
      fetchMock.mockResolvedValue(reponseJson([{ success: true }], 201));
      const fournisseur = await adaptateurAvecJeton();

      await fournisseur.pousserDisponibilites([
        {
          externalPropertyId: "10",
          externalRoomTypeId: "20",
          date: "2026-12-25",
          disponible: false,
        },
      ]);

      const [, init] = fetchMock.mock.calls[0] ?? [];
      expect(init?.method).toBe("POST");
      expect(JSON.parse(String(init?.body))).toEqual([
        {
          roomId: 20,
          calendar: [{ from: "2026-12-25", to: "2026-12-25", numAvail: 0 }],
        },
      ]);
    });

    it("découpe la poussée en lots de 100 jours par chambre", async () => {
      // Un `Response` ne se lit qu'une fois : chaque appel reçoit le sien.
      fetchMock.mockImplementation(async () =>
        reponseJson([{ success: true }], 201),
      );
      const fournisseur = await adaptateurAvecJeton();

      const jours = Array.from({ length: 150 }, (_, index) => ({
        externalPropertyId: "10",
        externalRoomTypeId: "20",
        date: `2027-01-${String((index % 28) + 1).padStart(2, "0")}`,
        disponible: false,
      }));
      await fournisseur.pousserDisponibilites(jours);

      expect(fetchMock).toHaveBeenCalledTimes(2);
      const tailles = fetchMock.mock.calls.map(([, init]) => {
        const corps = JSON.parse(String(init?.body)) as {
          calendar: unknown[];
        }[];
        return corps[0]?.calendar.length;
      });
      expect(tailles).toEqual([100, 50]);
    });

    it("exige un identifiant de chambre numérique pour pousser", async () => {
      fetchMock.mockResolvedValue(reponseJson([{ success: true }], 201));
      const fournisseur = await adaptateurAvecJeton();

      await expect(
        fournisseur.pousserDisponibilites([
          {
            externalPropertyId: "10",
            externalRoomTypeId: null,
            date: "2026-12-25",
            disponible: false,
          },
        ]),
      // `vi.resetModules()` donne à l'adaptateur sa propre copie de la classe :
      // on vérifie le code métier, pas l'identité de la classe.
      ).rejects.toMatchObject({ code: "FOURNISSEUR_INVALIDE" });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("ne rejoue pas un 409 de conflit métier", async () => {
      fetchMock.mockResolvedValue(
        reponseJson({ success: false, error: "conflit" }, 409),
      );
      const fournisseur = await adaptateurAvecJeton();

      await expect(
        fournisseur.pousserDisponibilites([
          {
            externalPropertyId: "10",
            externalRoomTypeId: "20",
            date: "2026-12-25",
            disponible: false,
          },
        ]),
      ).rejects.toMatchObject({ code: "FOURNISSEUR_CONFLIT" });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("refuse une lecture sans jeton configuré", async () => {
      vi.resetModules();
      vi.stubEnv("BEDS24_API_TOKEN", "");
      vi.stubEnv("BEDS24_REFRESH_TOKEN", "");
      const { Beds24Fournisseur } = await import(
        "@/infrastructure/adapters/fournisseurs/beds24"
      );

      await expect(
        new Beds24Fournisseur().lireDisponibilites("2026-12-24", "2026-12-25"),
      ).rejects.toMatchObject({ code: "FOURNISSEUR_INDISPONIBLE" });
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  describe.skipIf(!sandbox.actif)("contrat sandbox, opt-in", () => {
    const propriete = process.env.BEDS24_PROPERTY_ID ?? "";
    const chambre = process.env.BEDS24_ROOM_ID ?? "";

    it(
      "lit trois jours, ferme puis rouvre une date, et relit l'état poussé",
      async () => {
        const { Beds24Fournisseur } = await import(
          "@/infrastructure/adapters/fournisseurs/beds24"
        );
        const fournisseur = new Beds24Fournisseur();

        const connexion = await fournisseur.testerConnexion();
        expect(connexion.ok).toBe(true);

        const jour = new Date(Date.now() + 30 * 86_400_000)
          .toISOString()
          .slice(0, 10);
        const fin = new Date(Date.now() + 32 * 86_400_000)
          .toISOString()
          .slice(0, 10);

        const avant = await fournisseur.lireDisponibilites(
          jour,
          fin,
          propriete,
        );
        expect(avant.length).toBeGreaterThan(0);

        const fermeture = {
          externalPropertyId: propriete,
          externalRoomTypeId: chambre,
          date: jour,
          disponible: false,
        };
        await fournisseur.pousserDisponibilites([fermeture]);

        const apres = await fournisseur.lireDisponibilites(
          jour,
          fin,
          propriete,
        );
        const ligne = apres.find(
          (disponibilite) =>
            disponibilite.date === jour &&
            disponibilite.externalRoomTypeId === chambre,
        );
        expect(ligne?.disponible).toBe(false);

        // Remise en état : la sandbox reste utilisable par les autres preuves.
        await fournisseur.pousserDisponibilites([{ ...fermeture, disponible: true }]);
      },
      60_000,
    );
  });

  it("le contrat sandbox est explicitement sauté sans identifiants", () => {
    if (sandbox.actif) {
      expect(sandbox.raisons).toEqual([]);
      return;
    }
    expect(sandbox.raisons.length).toBeGreaterThan(0);
    expect(sandbox.raisons.join(" ")).toMatch(/SANDBOX_TESTS|BEDS24_/);
  });
});
