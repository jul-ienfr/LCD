/**
 * T114 — Contrat de l'adaptateur Beds24 : réservations et webhook.
 *
 * Deux niveaux, comme les autres contrats fournisseurs :
 *
 * 1. contrat de forme, toujours exécuté : le mapping des statuts Beds24 vers
 *    les trois statuts internes, la pagination (`pages.nextPageExists`), le
 *    rejet des lignes incomplètes, la vérification du secret de webhook en
 *    temps constant et le rafraîchissement du jeton (un seul appel pour deux
 *    synchronisations concurrentes) ;
 * 2. contrat sandbox, opt-in : sans `SANDBOX_TESTS=1` et les identifiants d'un
 *    compte sandbox, la partie réelle est sautée, jamais exécutée par défaut.
 *
 * Activation : `SANDBOX_TESTS=1`, `BEDS24_API_TOKEN` (ou
 * `BEDS24_REFRESH_TOKEN`), `BEDS24_PROPERTY_ID`, `BEDS24_WEBHOOK_SECRET`.
 * Procédure : `docs/runbooks/debloquer-gates-externes.md` § 1.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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

const sandbox = evaluerSandbox([
  "BEDS24_API_TOKEN",
  "BEDS24_PROPERTY_ID",
  "BEDS24_WEBHOOK_SECRET",
]);

beforeEach(() => {
  vi.resetModules();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("BEDS24_API_TOKEN", "beds24-token");
  vi.stubEnv("BEDS24_API_BASE", "https://beds24.test/v2");
  vi.stubEnv("BEDS24_WEBHOOK_SECRET", "beds24-webhook");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

async function adaptateur() {
  const { Beds24Fournisseur } = await import(
    "@/infrastructure/adapters/fournisseurs/beds24"
  );
  return new Beds24Fournisseur();
}

describe("Beds24 — contrat réservations et webhook (T114)", () => {
  describe("contrat de forme, toujours exécuté", () => {
    it("mappe les six statuts Beds24 vers les trois statuts internes", async () => {
      const statuts: [string, string][] = [
        ["confirmed", "confirmee"],
        ["cancelled", "annulee"],
        ["inquiry", "annulee"],
        ["new", "en_attente"],
        ["request", "en_attente"],
        ["black", "en_attente"],
      ];
      fetchMock.mockResolvedValue(
        reponseJson({
          success: true,
          data: statuts.map(([statut], index) => ({
            id: index + 1,
            propertyId: 10,
            roomId: 20,
            status: statut,
            arrival: "2026-12-24",
            departure: "2026-12-27",
            firstName: "Camille",
            lastName: "Durand",
            email: "[EMAIL_3]",
            price: 420.5,
            currency: "EUR",
            apiReference: `REF-${index + 1}`,
          })),
        }),
      );

      const reservations = await (await adaptateur()).recupererReservations(
        "2026-12-01",
        "2026-12-31",
        "10",
      );

      expect(reservations.map((reservation) => reservation.statut)).toEqual(
        statuts.map(([, attendu]) => attendu),
      );
      expect(reservations[0]).toEqual({
        externalId: "1",
        externalPropertyId: "10",
        externalRoomTypeId: "20",
        reference: "REF-1",
        arrivee: "2026-12-24",
        depart: "2026-12-27",
        statut: "confirmee",
        clientNom: "Camille Durand",
        clientEmail: "[EMAIL_3]",
        montantCentimes: 42_050,
        devise: "EUR",
      });
    });

    it("envoie la fenêtre, les six statuts et le jeton attendus", async () => {
      fetchMock.mockResolvedValue(reponseJson({ success: true, data: [] }));

      await (await adaptateur()).recupererReservations(
        "2026-12-01",
        "2026-12-31",
        "10",
      );

      const [url, init] = fetchMock.mock.calls[0] ?? [];
      const requete = new URL(String(url));
      expect(requete.pathname).toBe("/v2/bookings");
      expect(requete.searchParams.get("arrivalFrom")).toBe("2026-12-01");
      expect(requete.searchParams.get("arrivalTo")).toBe("2026-12-31");
      expect(requete.searchParams.get("propertyId")).toBe("10");
      expect(requete.searchParams.get("page")).toBe("1");
      expect(requete.searchParams.getAll("status[]").sort()).toEqual([
        "black",
        "cancelled",
        "confirmed",
        "inquiry",
        "new",
        "request",
      ]);
      expect(entetes(init).get("token")).toBe("beds24-token");
    });

    it("pagine tant que le fournisseur annonce une page suivante", async () => {
      fetchMock
        .mockResolvedValueOnce(
          reponseJson({
            success: true,
            data: [
              {
                id: 1,
                propertyId: 10,
                roomId: 20,
                status: "confirmed",
                arrival: "2026-12-24",
                departure: "2026-12-26",
              },
            ],
            pages: { nextPageExists: true },
          }),
        )
        .mockResolvedValueOnce(
          reponseJson({
            success: true,
            data: [
              {
                id: 2,
                propertyId: 10,
                roomId: 20,
                status: "confirmed",
                arrival: "2026-12-28",
                departure: "2026-12-30",
              },
            ],
            pages: { nextPageExists: false },
          }),
        );

      const reservations = await (await adaptateur()).recupererReservations(
        "2026-12-01",
        "2026-12-31",
      );

      expect(reservations.map((reservation) => reservation.externalId)).toEqual(
        ["1", "2"],
      );
      expect(fetchMock).toHaveBeenCalledTimes(2);
      const [secondeUrl] = fetchMock.mock.calls[1] ?? [];
      expect(new URL(String(secondeUrl)).searchParams.get("page")).toBe("2");
    });

    it("ignore une réservation sans date ou sans chambre", async () => {
      fetchMock.mockResolvedValue(
        reponseJson({
          success: true,
          data: [
            { id: 1, propertyId: 10, roomId: 20, status: "confirmed" },
            {
              id: 2,
              propertyId: 10,
              status: "confirmed",
              arrival: "2026-12-24",
              departure: "2026-12-26",
            },
            {
              id: 3,
              propertyId: 10,
              roomId: 20,
              status: "confirmed",
              arrival: "2026-12-24",
              departure: "2026-12-26",
            },
          ],
        }),
      );

      const reservations = await (await adaptateur()).recupererReservations(
        "2026-12-01",
        "2026-12-31",
      );

      expect(reservations.map((reservation) => reservation.externalId)).toEqual([
        "3",
      ]);
    });

    it("vérifie le secret du webhook en temps constant", async () => {
      const fournisseur = await adaptateur();
      const entree = (secret: string | null) => ({
        headers: new Headers(
          secret === null ? {} : { "x-lcd-webhook-secret": secret },
        ),
        corps: "{}",
      });

      expect(
        await fournisseur.verifierWebhook(entree("beds24-webhook")),
      ).toBe(true);
      // Même longueur, contenu différent : refusé sans lever d'exception.
      expect(
        await fournisseur.verifierWebhook(entree("beds24-webhooX")),
      ).toBe(false);
      // Longueur différente : refusé avant toute comparaison.
      expect(await fournisseur.verifierWebhook(entree("court"))).toBe(false);
      expect(await fournisseur.verifierWebhook(entree(null))).toBe(false);
    });

    it("refuse tout webhook quand aucun secret n'est configuré", async () => {
      vi.resetModules();
      vi.stubEnv("BEDS24_WEBHOOK_SECRET", "");
      const { Beds24Fournisseur } = await import(
        "@/infrastructure/adapters/fournisseurs/beds24"
      );

      const accepte = await new Beds24Fournisseur().verifierWebhook({
        headers: new Headers({ "x-lcd-webhook-secret": "" }),
        corps: "{}",
      });
      expect(accepte).toBe(false);
    });

    it("rafraîchit le jeton une seule fois pour deux appels concurrents", async () => {
      vi.resetModules();
      vi.stubEnv("BEDS24_REFRESH_TOKEN", "beds24-refresh");
      const { Beds24Fournisseur } = await import(
        "@/infrastructure/adapters/fournisseurs/beds24"
      );
      fetchMock.mockImplementation(async (url) =>
        String(url).includes("authentication/token")
          ? reponseJson({ token: "jeton-frais", expiresIn: 3600 })
          : reponseJson({ success: true, data: [] }),
      );

      const fournisseur = new Beds24Fournisseur();
      await Promise.all([
        fournisseur.recupererReservations("2026-12-01", "2026-12-31"),
        fournisseur.recupererReservations("2026-12-01", "2026-12-31"),
      ]);

      const rafraichissements = fetchMock.mock.calls.filter(([url]) =>
        String(url).includes("authentication/token"),
      );
      expect(rafraichissements).toHaveLength(1);
      const [, init] = rafraichissements[0] ?? [];
      expect(entetes(init).get("refreshtoken")).toBe("beds24-refresh");

      const lectures = fetchMock.mock.calls.filter(([url]) =>
        String(url).includes("/bookings"),
      );
      expect(lectures).toHaveLength(2);
      for (const [, appelInit] of lectures) {
        expect(entetes(appelInit).get("token")).toBe("jeton-frais");
      }
    });
  });

  describe.skipIf(!sandbox.actif)("contrat sandbox, opt-in", () => {
    it("lit 14 jours de réservations réelles sur le compte sandbox", async () => {
      const fournisseur = await adaptateur();
      const connexion = await fournisseur.testerConnexion();
      expect(connexion.ok).toBe(true);

      const debut = new Date().toISOString().slice(0, 10);
      const fin = new Date(Date.now() + 14 * 86_400_000)
        .toISOString()
        .slice(0, 10);

      const reservations = await fournisseur.recupererReservations(
        debut,
        fin,
        process.env.BEDS24_PROPERTY_ID,
      );

      expect(Array.isArray(reservations)).toBe(true);
      for (const reservation of reservations) {
        expect(reservation.arrivee).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(reservation.depart).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(["confirmee", "annulee", "en_attente"]).toContain(
          reservation.statut,
        );
      }

      const secret = process.env.BEDS24_WEBHOOK_SECRET ?? "";
      expect(
        await fournisseur.verifierWebhook({
          headers: new Headers({ "x-lcd-webhook-secret": secret }),
          corps: "{}",
        }),
      ).toBe(true);
      expect(
        await fournisseur.verifierWebhook({
          headers: new Headers({ "x-lcd-webhook-secret": `${secret}-faux` }),
          corps: "{}",
        }),
      ).toBe(false);
    }, 60_000);
  });

  it("le contrat sandbox reste sauté tant que les clés manquent", () => {
    if (sandbox.actif) {
      expect(sandbox.raisons).toEqual([]);
      return;
    }
    expect(sandbox.raisons.length).toBeGreaterThan(0);
    expect(sandbox.raisons.join(" ")).toMatch(/SANDBOX_TESTS|BEDS24_/);
  });
});
