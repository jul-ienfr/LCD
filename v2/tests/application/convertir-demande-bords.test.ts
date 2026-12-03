import { describe, expect, it } from "vitest";
import type { BlocageRepository } from "@/application/ports/blocage-repository";
import type { DemandeSejourRepository } from "@/application/ports/demande-sejour-repository";
import type { LogementRepository } from "@/application/ports/logement-repository";
import type { ReservationRepository } from "@/application/ports/reservation-repository";
import type { TarifRepository } from "@/application/ports/tarif-repository";
import { ConvertirDemandeEnReservation } from "@/application/use-cases/convertir-demande";
import { CreerDemandeSejour } from "@/application/use-cases/creer-demande-sejour";
import { DemanderReservationDirecte } from "@/application/use-cases/reservation-directe";
import type { Reservation } from "@/domain/reservation";
import { DemandeSejourRepositoryMemoire } from "../helpers/demande-sejour-repository-memoire";
import { courriel, INCONNU, LOGEMENT, TENANT } from "../helpers/identifiants-bords";
import { RestrictionSejourRepositoryMemoire } from "../helpers/restriction-sejour-repository-memoire";

const TARIFS = [
  { date: "2027-03-01", prixCentimes: 10_000 },
  { date: "2027-03-02", prixCentimes: 10_000 },
  { date: "2027-03-03", prixCentimes: 10_000 },
];

function creerDemandes() {
  const tarifs = {
    listerParMois: async () =>
      TARIFS.map((t) => ({
        ...t,
        prixParPersonneCentimes: null,
        personnesIncluses: 2,
      })),
  } as unknown as TarifRepository;

  const items: Reservation[] = [];
  const reservations = {
    chevauche: async () => false,
    trouverParRef: async (_t: string, ref: string) =>
      items.find((r) => r.ref === ref) ?? null,
    creer: async (data: {
      tenantId: string;
      logementId: string;
      ref: string;
      clientNom: string | null;
      clientEmail: string | null;
      voyageurs: number;
      debut: string;
      fin: string;
      montantCentimes: number;
      source: string;
    }) => {
      const reservation: Reservation = {
        id: `r-${items.length + 1}`,
        tenantId: data.tenantId,
        logementId: data.logementId,
        ref: data.ref,
        clientNom: data.clientNom,
        clientEmail: data.clientEmail,
        voyageurs: data.voyageurs,
        debut: data.debut,
        fin: data.fin,
        statut: "brouillon",
        montantCentimes: data.montantCentimes,
        source: data.source,
        fluxIcsId: null,
        departConfirmeLe: null,
        departNote: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      items.push(reservation);
      return reservation;
    },
  } as unknown as ReservationRepository;

  const blocages = { chevauche: async () => false } as unknown as BlocageRepository;
  const logements = {
    trouverParId: async (_t: string, id: string) =>
      id === LOGEMENT
        ? {
            id: LOGEMENT,
            tenantId: TENANT,
            code: "LCD-1",
            nom: "Villa test",
            statut: "actif",
            cutoffJours: 0,
            bufferJours: 0,
          }
        : null,
  } as unknown as LogementRepository;

  const demandes = new DemandeSejourRepositoryMemoire();
  const demander = new DemanderReservationDirecte(
    tarifs,
    reservations,
    blocages,
    logements,
    new RestrictionSejourRepositoryMemoire(),
  );

  return {
    demandes,
    items,
    demander,
    creer: new CreerDemandeSejour(demandes),
    convertir: new ConvertirDemandeEnReservation(demandes, demander),
  };
}

const BASE = {
  tenantId: TENANT,
  ref: "DEM-9001",
  nom: "Camille Durand",
  email: courriel("camille"),
  telephone: "0612345678",
  arrivee: "2027-03-01",
  depart: "2027-03-03",
  voyageurs: 3,
  message: "Avez-vous un lit bébé ?",
  logementId: LOGEMENT,
  source: "site",
};

describe("ConvertirDemandeEnReservation — bords", () => {
  it("refuse une demande introuvable", async () => {
    const cas = creerDemandes();
    await expect(
      cas.convertir.executer({ tenantId: TENANT, demandeId: INCONNU }),
    ).rejects.toMatchObject({ code: "SITE_INVALIDE" });
  });

  it("refuse la conversion d'une demande déjà refusée", async () => {
    const cas = creerDemandes();
    const { demande } = await cas.creer.executer(BASE);
    await cas.demandes.changerStatut(TENANT, demande.id, "refusee");

    await expect(
      cas.convertir.executer({ tenantId: TENANT, demandeId: demande.id }),
    ).rejects.toMatchObject({ code: "SITE_INVALIDE" });
  });

  it("utilise une référence fournie par l'appelant", async () => {
    const cas = creerDemandes();
    const { demande } = await cas.creer.executer(BASE);
    const resultat = await cas.convertir.executer({
      tenantId: TENANT,
      demandeId: demande.id,
      ref: "  DIR-MANUEL  ",
      aujourdhui: "2027-01-01",
    });
    expect(cas.items[0]?.ref).toBe("DIR-MANUEL");
    expect(resultat.dejaConvertie).toBe(false);
  });

  it("force un logement différent de celui demandé", async () => {    const cas = creerDemandes();
    const { demande } = await cas.creer.executer({
      ...BASE,
      logementId: null,
    });
    const resultat = await cas.convertir.executer({
      tenantId: TENANT,
      demandeId: demande.id,
      logementId: `  ${LOGEMENT}  `,
      aujourdhui: "2027-01-01",
    });
    expect(cas.items[0]?.logementId).toBe(LOGEMENT);
    expect(resultat.demande.statut).toBe("convertie");
  });

  it("dérive une source depuis la référence quand la source stockée est invalide", async () => {
    const cas = creerDemandes();
    const { demande } = await cas.creer.executer(BASE);
    // Ligne héritée : source vide, non conforme au format attendu.
    cas.demandes.rows[0]!.source = "";

    await cas.convertir.executer({
      tenantId: TENANT,
      demandeId: demande.id,
      aujourdhui: "2027-01-01",
    });
    expect(cas.items[0]?.source).toBe("demande:dem-9001");
  });

  it("conserve une source UTM valide telle quelle", async () => {
    const cas = creerDemandes();
    const { demande } = await cas.creer.executer({
      ...BASE,
      source: "utm:instagram/cpc",
    });
    await cas.convertir.executer({
      tenantId: TENANT,
      demandeId: demande.id,
      aujourdhui: "2027-01-01",
    });
    expect(cas.items[0]?.source).toBe("utm:instagram/cpc");
  });

  it("retombe sur la demande lue si le rattachement renvoie null", async () => {
    const cas = creerDemandes();
    const { demande } = await cas.creer.executer(BASE);
    const memo = cas.demandes;
    const enPanne: DemandeSejourRepository = {
      creer: memo.creer.bind(memo),
      listerParTenant: memo.listerParTenant.bind(memo),
      trouverParId: memo.trouverParId.bind(memo),
      trouverParRef: memo.trouverParRef.bind(memo),
      changerStatut: memo.changerStatut.bind(memo),
      rattacherReservation: async () => null,
    };
    const conversations = new ConvertirDemandeEnReservation(
      enPanne,
      cas.demander,
    );

    const resultat = await conversations.executer({
      tenantId: TENANT,
      demandeId: demande.id,
      aujourdhui: "2027-01-01",
    });
    expect(resultat.demande.id).toBe(demande.id);
    expect(resultat.demande.statut).toBe("nouvelle");
    expect(resultat.dejaConvertie).toBe(false);
  });
});
