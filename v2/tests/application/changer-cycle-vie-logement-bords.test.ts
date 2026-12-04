import { describe, expect, it } from "vitest";
import { ChangerCycleVieLogement } from "@/application/use-cases/changer-cycle-vie-logement";
import type { LogementRepository } from "@/application/ports/logement-repository";
import type { Logement } from "@/domain/logement";
import { LogementRepositoryMemoire } from "../helpers/logement-repository-memoire";
import { ReservationRepositoryMemoire } from "../helpers/reservation-repository-memoire";

const TENANT = "t-cycle0001";

function logement(over: Partial<Logement> = {}): Logement {
  const maintenant = new Date();
  return {
    id: "l-cycle0002",
    tenantId: TENANT,
    code: "gite-cycle",
    nom: "Gîte cycle",
    coproVerifiee: false,
    strategiePrix: "equilibre",
    publication: "brouillon",
    statut: "actif",
    createdAt: maintenant,
    updatedAt: maintenant,
    ...over,
  };
}

function depotLogements(
  over: Partial<LogementRepository>,
): LogementRepository {
  const base = new LogementRepositoryMemoire();
  return {
    creer: (data) => base.creer(data),
    listerParTenant: (t) => base.listerParTenant(t),
    trouverParCode: (t, c) => base.trouverParCode(t, c),
    trouverParId: (t, id) => base.trouverParId(t, id),
    mettreAJourGuide: (t, id, data) => base.mettreAJourGuide(t, id, data),
    mettreAJourWifiInvite: (t, id, data) =>
      base.mettreAJourWifiInvite(t, id, data),
    mettreAJourWifiPrincipal: (t, id, data) =>
      base.mettreAJourWifiPrincipal(t, id, data),
    definirCopro: (t, id, v) => base.definirCopro(t, id, v),
    definirCutoff: (t, id, j) => base.definirCutoff(t, id, j),
    definirBuffer: (t, id, j) => base.definirBuffer(t, id, j),
    definirStrategiePrix: (t, id, s) => base.definirStrategiePrix(t, id, s),
    changerStatut: (t, id, s) => base.changerStatut(t, id, s),
    changerPublication: (t, id, p) => base.changerPublication(t, id, p),
    ...over,
  };
}

describe("cycle de vie logement — chemins défensifs", () => {
  it("refuse d'archiver un logement introuvable", async () => {
    const cas = new ChangerCycleVieLogement(
      depotLogements({}),
      new ReservationRepositoryMemoire(),
    );
    await expect(
      cas.archiver({ tenantId: TENANT, logementId: "absent", aujourdHui: "2026-10-25" }),
    ).rejects.toMatchObject({ code: "LOGEMENT_INTROUVABLE" });
  });

  it("refuse de restaurer un logement introuvable", async () => {
    const cas = new ChangerCycleVieLogement(
      depotLogements({}),
      new ReservationRepositoryMemoire(),
    );
    await expect(
      cas.restaurer({ tenantId: TENANT, logementId: "absent" }),
    ).rejects.toMatchObject({ code: "LOGEMENT_INTROUVABLE" });
  });

  it("échoue si l'archivage ne peut plus retrouver le logement", async () => {
    const existant = logement();
    const cas = new ChangerCycleVieLogement(
      depotLogements({
        trouverParId: async () => existant,
        changerStatut: async () => null,
      }),
      new ReservationRepositoryMemoire(),
    );
    await expect(
      cas.archiver({ tenantId: TENANT, logementId: existant.id, aujourdHui: "2026-10-25" }),
    ).rejects.toMatchObject({ code: "LOGEMENT_INTROUVABLE" });
  });

  it("retombe sur le logement archivé quand la dépublication échoue", async () => {
    const existant = logement();
    const cas = new ChangerCycleVieLogement(
      depotLogements({
        trouverParId: async () => existant,
        changerStatut: async () => ({ ...existant, statut: "archive" }),
        changerPublication: async () => null,
      }),
      new ReservationRepositoryMemoire(),
    );
    const resultat = await cas.archiver({
      tenantId: TENANT,
      logementId: existant.id,
      aujourdHui: "2026-10-25",
    });
    expect(resultat.logement.statut).toBe("archive");
    expect(resultat.dejaArchive).toBe(false);
  });

  it("considère déjà actif un logement non archivé", async () => {
    const existant = logement();
    const cas = new ChangerCycleVieLogement(
      depotLogements({ trouverParId: async () => existant }),
      new ReservationRepositoryMemoire(),
    );
    const resultat = await cas.restaurer({
      tenantId: TENANT,
      logementId: existant.id,
    });
    expect(resultat.dejaActif).toBe(true);
  });

  it("échoue si la restauration ne peut plus retrouver le logement", async () => {
    const existant = logement({ statut: "archive" });
    const cas = new ChangerCycleVieLogement(
      depotLogements({
        trouverParId: async () => existant,
        changerStatut: async () => null,
      }),
      new ReservationRepositoryMemoire(),
    );
    await expect(
      cas.restaurer({ tenantId: TENANT, logementId: existant.id }),
    ).rejects.toMatchObject({ code: "LOGEMENT_INTROUVABLE" });
  });

  it("retombe sur le logement réactivé quand la dépublication échoue", async () => {
    const existant = logement({ statut: "archive" });
    const cas = new ChangerCycleVieLogement(
      depotLogements({
        trouverParId: async () => existant,
        changerStatut: async () => ({ ...existant, statut: "actif" }),
        changerPublication: async () => null,
      }),
      new ReservationRepositoryMemoire(),
    );
    const resultat = await cas.restaurer({
      tenantId: TENANT,
      logementId: existant.id,
    });
    expect(resultat.logement.statut).toBe("actif");
    expect(resultat.dejaActif).toBe(false);
  });

  it("liste au plus cinq références bloquantes dans le message", async () => {
    const existant = logement();
    const reservations = new ReservationRepositoryMemoire();
    for (let index = 0; index < 6; index += 1) {
      await reservations.creer({
        tenantId: TENANT,
        logementId: existant.id,
        ref: `RESA-BLOC-${index}`,
        voyageurs: 2,
        debut: "2026-12-20",
        fin: "2026-12-27",
        montantCentimes: 90_000,
      });
    }
    const cas = new ChangerCycleVieLogement(
      depotLogements({ trouverParId: async () => existant }),
      reservations,
    );
    await expect(
      cas.archiver({ tenantId: TENANT, logementId: existant.id, aujourdHui: "2026-10-25" }),
    ).rejects.toMatchObject({
      code: "LOGEMENT_ARCHIVAGE_BLOQUE",
      message: expect.stringContaining("6 réservation(s)"),
    });
    await expect(
      cas.archiver({ tenantId: TENANT, logementId: existant.id, aujourdHui: "2026-10-25" }),
    ).rejects.toMatchObject({
      message: expect.not.stringContaining("RESA-BLOC-5"),
    });
  });
});