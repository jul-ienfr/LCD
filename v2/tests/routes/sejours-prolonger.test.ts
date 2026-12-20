/**
 * Prolongation d'un séjour (spec 008, T022 ter / T023 / T024).
 *
 * Ce que ces tests prouvent, route comprise :
 *  - un blocage manuel refuse la prolongation (`409 blocage`), sans écriture ;
 *  - blocage retiré, la même demande passe ;
 *  - la prolongation étend la réservation sans qu'aucun jeton ne soit réémis ;
 *  - un départ tardif non facturé est remplacé, un départ tardif facturé est
 *    déduit — jamais facturé deux fois ;
 *  - après `valideA`, la prolongation est refusée ;
 *  - l'aperçu ne fait aucune écriture.
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({
  chevauche: false,
  deplacer: [] as Array<Record<string, unknown>>,
  etendre: [] as Array<Record<string, unknown>>,
  extraStatuts: [] as Array<Record<string, unknown>>,
  extras: [] as Array<{ id: string; type: string; statut: string; prixCentimes: number }>,
  reservation: {
    id: "resa-1",
    ref: "REF-1",
    logementId: "log-1",
    debut: "2027-03-10",
    fin: "2027-03-14",
    statut: "confirmee",
    montantCentimes: 40_000,
  },
  tarifs: [
    { date: "2027-03-14", prixCentimes: 12_000 },
    { date: "2027-03-15", prixCentimes: 13_000 },
  ],
}));

vi.mock("@/lib/voyageur-token", () => ({
  verifierTokenVoyageur: () => ({
    tenantId: "tenant-1",
    reservationId: "resa-1",
    logementId: "log-1",
  }),
}));
vi.mock("@/lib/server/cloture-sejour", () => ({
  clotureDeSejour: async () => null,
}));
vi.mock("@/lib/server/session", () => ({
  verifierAccesApi: () => null,
  requireSession: () => ({ user: { id: "u1", email: "hote@test" } }),
  tenantIdDeSession: () => "tenant-1",
}));
vi.mock("@/infrastructure/db/client", () => ({
  withTenant: async (
    _tenant: string,
    callback: (tx: unknown) => Promise<unknown>,
  ) =>
    callback({
      insert: () => ({ values: async () => undefined }),
    }),
}));
vi.mock("@/infrastructure/db/schema", () => ({ auditLogs: {} }));
vi.mock("@/infrastructure/db/repositories/reservation-repository", () => ({
  DrizzleReservationRepository: class {
    async trouverParId() {
      return etat.reservation;
    }
    async deplacer(
      _tenant: string,
      _id: string,
      debut: string,
      fin: string,
    ) {
      etat.deplacer.push({ debut, fin });
      return { ...etat.reservation, fin };
    }
  },
}));
vi.mock("@/infrastructure/db/repositories/logement-repository", () => ({
  DrizzleLogementRepository: class {
    async trouverParId() {
      return {
        id: "log-1",
        checkinHeure: "15:00",
        checkoutHeure: "11:00",
        prolongationPolitique: "grille_courante",
        prolongationRemiseBp: 1000,
      };
    }
  },
}));
vi.mock("@/infrastructure/db/repositories/blocage-repository", () => ({
  DrizzleBlocageRepository: class {
    async chevauche() {
      return etat.chevauche;
    }
  },
}));
vi.mock("@/infrastructure/db/repositories/tarif-repository", () => ({
  DrizzleTarifRepository: class {
    async listerParMois() {
      return etat.tarifs;
    }
  },
}));
vi.mock("@/infrastructure/db/repositories/demandes-extra-repository", () => ({
  DrizzleDemandesExtraRepository: class {
    async listerParReservation() {
      return etat.extras;
    }
    async marquerStatut(
      _tenant: string,
      id: string,
      statut: string,
      options: Record<string, unknown>,
    ) {
      etat.extraStatuts.push({ id, statut, ...options });
      return null;
    }
  },
}));
vi.mock("@/infrastructure/db/repositories/guides-repository", () => ({
  DrizzleAccesSerrureRepository: class {
    async etendreFenetre(
      tenantId: string,
      reservationId: string,
      valideA: string,
      options: Record<string, unknown>,
    ) {
      etat.etendre.push({ tenantId, reservationId, valideA, ...options });
      return 1;
    }
  },
}));

import { POST } from "@/routes/api/sejours/prolonger/+server";

function requete(
  corps: Record<string, unknown>,
  options: { apercu?: boolean } = {},
) {
  const url = new URL("https://lcd.test/api/sejours/prolonger?t=jeton");
  if (options.apercu) url.searchParams.set("apercu", "1");
  return {
    request: new Request(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(corps),
    }),
    url,
    locals: {},
  };
}

const corps = { nouvelleFin: "2027-03-16" };

beforeEach(() => {
  etat.chevauche = false;
  etat.deplacer.length = 0;
  etat.etendre.length = 0;
  etat.extraStatuts.length = 0;
  etat.extras = [];
  etat.reservation = {
    id: "resa-1",
    ref: "REF-1",
    logementId: "log-1",
    debut: "2027-03-10",
    fin: "2027-03-14",
    statut: "confirmee",
    montantCentimes: 40_000,
  };
});

describe("POST /api/sejours/prolonger", () => {
  it("refuse une prolongation qui chevauche un blocage, sans écrire", async () => {
    etat.chevauche = true;
    const reponse = await POST(requete(corps) as never);
    expect(reponse.status).toBe(409);
    expect(await reponse.json()).toEqual({ erreur: "blocage" });
    expect(etat.deplacer).toHaveLength(0);
  });

  it("blocage retiré : la même demande passe", async () => {
    etat.chevauche = true;
    await POST(requete(corps) as never);
    etat.chevauche = false;

    const reponse = await POST(requete(corps) as never);
    expect(reponse.status).toBe(200);
    expect(etat.deplacer).toEqual([
      { debut: "2027-03-10", fin: "2027-03-16" },
    ]);
  });

  it("prolonge, calcule les nuits et n'émet aucun jeton", async () => {
    const reponse = await POST(requete(corps) as never);
    const corpsReponse = (await reponse.json()) as Record<string, unknown>;

    expect(reponse.status).toBe(200);
    expect(etat.deplacer).toEqual([
      { debut: "2027-03-10", fin: "2027-03-16" },
    ]);
    expect(corpsReponse).toMatchObject({
      apercu: false,
      nuits: 2,
      montantAjouteCentimes: 25_000,
      creditDepartTardifCentimes: 0,
      extrasRemplaces: 0,
    });
    expect(corpsReponse).not.toHaveProperty("token");

    // FR-009 : le code de serrure actif suit la nouvelle fin (11 h au départ).
    expect(etat.etendre).toEqual([
      {
        tenantId: "tenant-1",
        reservationId: "resa-1",
        valideA: "2027-03-16T11:00:00.000Z",
        par: "voyageur:resa-1",
      },
    ]);

    // Aucune réémission : le module n'importe même pas `creerTokenVoyageur`.
    const source = readFileSync(
      fileURLToPath(
        new URL("../../src/routes/api/sejours/prolonger/+server.ts", import.meta.url),
      ),
      "utf8",
    );
    expect(source).not.toContain("creerTokenVoyageur");
  });

  it("remplace une demande de départ tardif non facturée", async () => {
    etat.extras = [
      { id: "extra-1", type: "depart-tardif", statut: "demande", prixCentimes: 5_000 },
    ];

    const reponse = await POST(requete(corps) as never);
    const corpsReponse = (await reponse.json()) as Record<string, unknown>;

    expect(reponse.status).toBe(200);
    expect(corpsReponse).toMatchObject({
      montantAjouteCentimes: 25_000,
      extrasRemplaces: 1,
    });
    expect(etat.extraStatuts).toEqual([
      expect.objectContaining({
        id: "extra-1",
        statut: "refusee",
        par: "voyageur:resa-1",
        motifRefus: expect.stringContaining("prolongation"),
      }),
    ]);
  });

  it("déduit un départ tardif déjà facturé au lieu de le facturer deux fois", async () => {
    etat.extras = [
      { id: "extra-2", type: "depart-tardif", statut: "facturee", prixCentimes: 5_000 },
    ];

    const reponse = await POST(requete(corps) as never);
    const corpsReponse = (await reponse.json()) as Record<string, unknown>;

    expect(corpsReponse).toMatchObject({
      montantAjouteCentimes: 20_000,
      creditDepartTardifCentimes: 5_000,
      extrasRemplaces: 0,
    });
    // Un extra facturé n'est jamais « refusé » : il a été payé.
    expect(etat.extraStatuts).toHaveLength(0);
  });

  it("ne facture jamais un montant négatif", async () => {
    etat.extras = [
      { id: "extra-3", type: "depart-tardif", statut: "facturee", prixCentimes: 40_000 },
    ];
    const reponse = await POST(requete(corps) as never);
    const corpsReponse = (await reponse.json()) as Record<string, unknown>;
    expect(corpsReponse.montantAjouteCentimes).toBe(0);
    expect(corpsReponse.creditDepartTardifCentimes).toBe(40_000);
  });

  it("l'aperçu montre le prix sans rien écrire", async () => {
    etat.extras = [
      { id: "extra-2", type: "depart-tardif", statut: "facturee", prixCentimes: 5_000 },
    ];
    const reponse = await POST(requete(corps, { apercu: true }) as never);
    const corpsReponse = (await reponse.json()) as Record<string, unknown>;

    expect(reponse.status).toBe(200);
    expect(corpsReponse).toMatchObject({
      apercu: true,
      montantAjouteCentimes: 20_000,
      creditDepartTardifCentimes: 5_000,
    });
    expect(etat.deplacer).toHaveLength(0);
    expect(etat.extraStatuts).toHaveLength(0);
  });

  it("refuse après la fin du séjour (FR-010)", async () => {
    etat.reservation = {
      ...etat.reservation,
      debut: "2026-11-01",
      fin: "2026-11-05",
    };
    const reponse = await POST(
      requete({ nouvelleFin: "2026-11-07" }) as never,
    );
    expect(reponse.status).toBe(409);
    expect(await reponse.json()).toMatchObject({ erreur: "sejour_termine" });
    expect(etat.deplacer).toHaveLength(0);
  });
});
