import { afterEach, describe, expect, it, vi } from "vitest";
import {
  construireEvenementSentry,
  envoyerEvenementSentry,
  parserDsnSentry,
} from "@/lib/telemetry";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("télémétrie Sentry", () => {
  it("parse une DSN", () => {
    const cible = parserDsnSentry(
      "https://abc123@o42.ingest.sentry.io/456789",
    );
    expect(cible).toEqual({
      endpoint: "https://o42.ingest.sentry.io/api/456789/store/",
      clePublique: "abc123",
      projet: "456789",
    });
    expect(parserDsnSentry("pas une dsn")).toBeNull();
    expect(parserDsnSentry("https://@host/1")).toBeNull();
  });

  it("construit un événement et masque les secrets", () => {
    const erreur = new Error("boom");
    erreur.name = "TypeError";
    const evenement = construireEvenementSentry("test", erreur, {
      password: "secret",
      token: "abc",
      utilisateur: "julie",
      imbrique: { apiKey: "xyz" },
    });

    expect(evenement.message).toBe("test");
    expect(evenement.exception).toMatchObject({
      values: [{ type: "TypeError", value: "boom" }],
    });
    expect(evenement.extra).toMatchObject({
      password: "[masqué]",
      token: "[masqué]",
      utilisateur: "julie",
      imbrique: { apiKey: "[masqué]" },
    });
  });

  it("envoie l'événement à l'endpoint Sentry", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await envoyerEvenementSentry(
      "https://abc123@o42.ingest.sentry.io/456789",
      { event_id: "1", message: "test" },
    );

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, options] = fetchMock.mock.calls[0] as [
      string,
      RequestInit,
    ];
    expect(url).toBe("https://o42.ingest.sentry.io/api/456789/store/");
    expect(String(options.headers && (options.headers as Record<string, string>)["X-Sentry-Auth"])).toContain(
      "sentry_key=abc123",
    );
  });

  it("rejoue un 503 avec backoff et conserve l’identifiant d’événement", async () => {
    vi.useFakeTimers();
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("", { status: 503 }))
      .mockResolvedValueOnce(new Response("", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const evenement = { event_id: "a".repeat(32), message: "test" };

    const envoi = envoyerEvenementSentry(
      "https://abc123@o42.ingest.sentry.io/456789",
      evenement,
    );
    await vi.runAllTimersAsync();
    await envoi;

    expect(fetchMock).toHaveBeenCalledTimes(2);
    for (const [, options] of fetchMock.mock.calls as [string, RequestInit][]) {
      expect(JSON.parse(String(options.body))).toEqual(evenement);
    }
  });

  it("rejoue une erreur réseau avant de réussir", async () => {
    vi.useFakeTimers();
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error("ECONNRESET"))
      .mockResolvedValueOnce(new Response("", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const envoi = envoyerEvenementSentry(
      "https://abc123@o42.ingest.sentry.io/456789",
      { event_id: "b".repeat(32) },
    );
    await vi.runAllTimersAsync();
    await envoi;

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("ne rejoue pas un refus métier 4xx", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("", { status: 401 }));
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "error").mockImplementation(() => {});

    await envoyerEvenementSentry(
      "https://abc123@o42.ingest.sentry.io/456789",
      { event_id: "c".repeat(32) },
    );

    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("ne lève pas si Sentry est indisponible", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("réseau")));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const envoi = envoyerEvenementSentry(
      "https://abc123@o42.ingest.sentry.io/456789",
      { event_id: "1" },
    );
    await vi.runAllTimersAsync();
    await expect(envoi).resolves.toBeUndefined();
  });
});
