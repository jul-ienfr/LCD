/**
 * Tests du domaine Wi-Fi invité : génération de clé, validation, durée et
 * réutilisation d'une clé encore valable.
 */
import { describe, expect, it } from "vitest";
import {
  CLE_MAX,
  CLE_MIN,
  MARGE_MENAGE_HEURES,
  cleEncoreValable,
  cleValide,
  dureeCleHeures,
  echapperWifi,
  genererCleInvite,
  qrWifi,
  refRotationWifi,
} from "@/domain/wifi-invite";
import { ErreurMetier } from "@/domain/erreurs";

const JOUR = 24 * 3_600_000;
const MAINTENANT = Date.parse("2026-12-01T10:00:00.000Z");

describe("genererCleInvite", () => {
  it("génère 12 caractères par défaut, sans caractères ambigus", () => {
    for (let i = 0; i < 20; i++) {
      const cle = genererCleInvite();
      expect(cle).toHaveLength(12);
      expect(cle).toMatch(/^[A-HJ-NP-Za-km-z2-9]+$/u);
    }
  });

  it("respecte une longueur demandée dans les bornes", () => {
    expect(genererCleInvite(CLE_MIN)).toHaveLength(CLE_MIN);
    expect(genererCleInvite(CLE_MAX)).toHaveLength(CLE_MAX);
  });

  it("refuse une longueur hors bornes", () => {
    expect(() => genererCleInvite(CLE_MIN - 1)).toThrow(ErreurMetier);
    expect(() => genererCleInvite(CLE_MAX + 1)).toThrow(/invalide/);
  });

  it("est déterministe avec une source injectée", () => {
    expect(genererCleInvite(CLE_MIN, () => 0)).toBe("A".repeat(CLE_MIN));
  });
});

describe("cleValide", () => {
  it("accepte les bornes WPA2", () => {
    expect(cleValide("a".repeat(CLE_MIN))).toBe(true);
    expect(cleValide("a".repeat(CLE_MAX))).toBe(true);
  });

  it("refuse hors bornes", () => {
    expect(cleValide("a".repeat(CLE_MIN - 1))).toBe(false);
    expect(cleValide("a".repeat(CLE_MAX + 1))).toBe(false);
  });
});

describe("dureeCleHeures", () => {
  it("couvre le séjour plus la marge ménage", () => {
    const depart = "2026-12-05";
    const attendu =
      Math.ceil((Date.parse("2026-12-05T12:00:00.000Z") - MAINTENANT) / 3_600_000) +
      MARGE_MENAGE_HEURES;
    expect(dureeCleHeures({ depart, maintenantMs: MAINTENANT })).toBe(attendu);
  });

  it("applique une marge personnalisée", () => {
    const depart = "2026-12-05";
    const base = dureeCleHeures({ depart, margeHeures: 0, maintenantMs: MAINTENANT });
    expect(
      dureeCleHeures({ depart, margeHeures: 10, maintenantMs: MAINTENANT }),
    ).toBe(base + 10);
  });

  it("borne à 1 heure minimum pour un départ passé", () => {
    expect(
      dureeCleHeures({ depart: "2026-11-01", maintenantMs: MAINTENANT }),
    ).toBe(1);
  });

  it("borne au maximum demandé", () => {
    expect(
      dureeCleHeures({
        depart: "2027-12-31",
        maximumHeures: 48,
        maintenantMs: MAINTENANT,
      }),
    ).toBe(48);
  });

  it("refuse un format de date invalide", () => {
    expect(() => dureeCleHeures({ depart: "05/12/2026" })).toThrow(
      ErreurMetier,
    );
  });

  it("refuse une date inexistante", () => {
    expect(() => dureeCleHeures({ depart: "2026-13-45" })).toThrow(ErreurMetier);
  });
});

describe("cleEncoreValable", () => {
  it("est fausse sans expiration", () => {
    expect(cleEncoreValable({ expireLe: null })).toBe(false);
  });

  it("est fausse pour une date illisible", () => {
    expect(cleEncoreValable({ expireLe: "demain" })).toBe(false);
  });

  it("est fausse pour une expiration passée", () => {
    expect(
      cleEncoreValable({
        expireLe: new Date(MAINTENANT - 1).toISOString(),
        maintenant: new Date(MAINTENANT),
      }),
    ).toBe(false);
  });

  it("est vraie pour une expiration future", () => {
    expect(
      cleEncoreValable({
        expireLe: new Date(MAINTENANT + JOUR).toISOString(),
        maintenant: new Date(MAINTENANT),
      }),
    ).toBe(true);
  });
});

describe("référence et QR", () => {
  it("construit une référence stable", () => {
    expect(refRotationWifi("log1", "2026-12-05")).toBe("wifi:log1:2026-12-05");
  });

  it("échappe les caractères réservés du format WIFI:", () => {
    expect(echapperWifi("a;b,c:d\\e")).toBe("a\\;b\\,c\\:d\\\\e");
  });

  it("produit un QR WPA conforme", () => {
    expect(qrWifi("LCD-Guest-log1", "abc12345")).toBe(
      "WIFI:T:WPA;S:LCD-Guest-log1;P:abc12345;;",
    );
  });
});
