import { describe, expect, it } from "vitest";
import {
  abonnementPushValide,
  construireNotificationJournee,
} from "@/domain/push-notification";

describe("notification push", () => {
  it("résume messages, arrivées et départs", () => {
    const notification = construireNotificationJournee({
      messagesNonLus: 3,
      arrivees: 2,
      departs: 1,
    });
    expect(notification).toEqual({
      titre: "LCD Parc",
      corps: "3 messages non lus · 2 arrivées aujourd'hui · 1 départ aujourd'hui",
      url: "/hote",
    });
  });

  it("n'envoie rien quand la journée est vide", () => {
    expect(
      construireNotificationJournee({
        messagesNonLus: 0,
        arrivees: 0,
        departs: 0,
      }),
    ).toBeNull();
  });

  it("accorde au singulier", () => {
    expect(
      construireNotificationJournee({
        messagesNonLus: 1,
        arrivees: 0,
        departs: 0,
      })?.corps,
    ).toBe("1 message non lu");
  });

  it("valide un abonnement https complet", () => {
    expect(
      abonnementPushValide({
        endpoint: "https://push.example.test/abc",
        p256dh: "B".repeat(40),
        auth: "A".repeat(16),
      }),
    ).toBe(true);
  });

  it("refuse un endpoint non https ou des clés vides", () => {
    expect(
      abonnementPushValide({
        endpoint: "http://push.example.test/abc",
        p256dh: "B".repeat(40),
        auth: "A".repeat(16),
      }),
    ).toBe(false);
    expect(
      abonnementPushValide({
        endpoint: "https://push.example.test/abc",
        p256dh: "",
        auth: "A".repeat(16),
      }),
    ).toBe(false);
    expect(abonnementPushValide({})).toBe(false);
  });
});

describe("abonnement push illisible", () => {
  it("refuse une URL invalide ou non HTTPS", () => {
    const base = { p256dh: "B".repeat(40), auth: "A".repeat(16) };
    expect(abonnementPushValide({ ...base, endpoint: "pas une url" })).toBe(false);
    expect(
      abonnementPushValide({ ...base, endpoint: "http://push.example.test/abc" }),
    ).toBe(false);
  });
});

describe("notification sans message", () => {
  it("ne mentionne que les arrivées et départs", () => {
    const notification = construireNotificationJournee({
      messagesNonLus: 0,
      arrivees: 2,
      departs: 1,
    });
    expect(notification?.corps).not.toContain("message");
    expect(notification?.corps).toContain("arrivée");
  });
});
