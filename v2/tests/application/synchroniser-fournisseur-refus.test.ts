import { beforeEach, describe, expect, it } from "vitest";
import { ImporterReservationsFournisseur } from "@/application/use-cases/importer-reservations-fournisseur";
import { SynchroniserFournisseur } from "@/application/use-cases/synchroniser-fournisseur";
import type {
  DisponibiliteJour,
  EntreeWebhook,
  FournisseurCanal,
  ReservationExterne,
  RestrictionJour,
  TarifJour,
} from "@/application/ports/fournisseur-canal";
import { ficheFournisseur, type CodeFournisseur } from "@/domain/fournisseur";
import { BlocageRepositoryMemoire } from "../helpers/blocage-repository-memoire";
import { FournisseurRepositoryMemoire } from "../helpers/fournisseur-repository-memoire";
import { ReservationRepositoryMemoire } from "../helpers/reservation-repository-memoire";
import { RestrictionSejourRepositoryMemoire } from "../helpers/restriction-sejour-repository-memoire";
import { TarifRepositoryMemoire } from "../helpers/tarif-repository-memoire";
import { TenantRepositoryMemoire } from "../helpers/tenant-repository-memoire";

/**
 * Synchronisation fournisseur — branches de refus, de capacité et d'erreur
 * (couverture 100 %, FR-030). Complète `synchroniser-fournisseur.test.ts`,
 * qui couvre les parcours nominaux et les cas métier.
 */

const TENANT = "[CARD_1]-8111-111111111111";
const LOGEMENT = "22222222-[PHONE_1]-222222222222";

class FournisseurEspion implements FournisseurCanal {
  readonly code: CodeFournisseur;
  readonly mode;
  readonly capacites;
  readonly disponibilites: DisponibiliteJour[][] = [];
  readonly tarifs: TarifJour[][] = [];
  readonly restrictions: RestrictionJour[][] = [];
  reservations: ReservationExterne[] = [];

  constructor(code: CodeFournisseur) {
    const fiche = ficheFournisseur(code);
    if (!fiche) throw new Error("Fournisseur de test inconnu.");
    this.code = code;
    this.mode = fiche.mode;
    this.capacites = fiche.capacites;
  }

  async testerConnexion() {
    return { ok: true, message: "ok" };
  }
  async listerLogements() {
    return [];
  }
  async recupererReservations(): Promise<ReservationExterne[]> {
    return this.reservations;
  }
  async pousserDisponibilites(changements: readonly DisponibiliteJour[]) {
    this.disponibilites.push([...changements]);
  }
  async pousserTarifs(tarifs: readonly TarifJour[]) {
    this.tarifs.push([...tarifs]);
  }
  async pousserRestrictions(restrictions: readonly RestrictionJour[]) {
    this.restrictions.push([...restrictions]);
  }
  async verifierWebhook(_entree: EntreeWebhook) {
    return true;
  }
}

describe("SynchroniserFournisseur — refus et capacité", () => {
  let fournisseurs: FournisseurRepositoryMemoire;
  let reservations: ReservationRepositoryMemoire;
  let blocages: BlocageRepositoryMemoire;
  let tarifs: TarifRepositoryMemoire;
  let restrictions: RestrictionSejourRepositoryMemoire;
  let tenants: TenantRepositoryMemoire;
  let fournisseur: FournisseurEspion;

  beforeEach(async () => {
    fournisseurs = new FournisseurRepositoryMemoire();
    for (const code of ["beds24", "channex", "smoobu", "hostport", "nobeds"] as const) {
      await fournisseurs.definirActivation(code, true, "test");
    }
    reservations = new ReservationRepositoryMemoire();
    blocages = new BlocageRepositoryMemoire();
    tarifs = new TarifRepositoryMemoire();
    restrictions = new RestrictionSejourRepositoryMemoire();
    tenants = new TenantRepositoryMemoire();
    tenants.ajouter({
      id: TENANT,
      slug: "lcd",
      nom: "LCD Parc",
      nature: "nom_propre",
      regime: "micro_bic_non_classe",
      tva: "non",
      siren: null,
      adresse: null,
      mentionsLegales: null,
      statut: "actif",
      ventesSuspendues: false,
      ventesSuspenduesMotif: null,
      ventesSuspenduesLe: null,
      lectureSeule: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    fournisseur = new FournisseurEspion("beds24");
    await fournisseurs.affecter({
      tenantId: TENANT,
      logementId: LOGEMENT,
      fournisseurCode: "beds24",
      externalPropertyId: "prop-1",
      externalRoomTypeId: "123",
      externalRatePlanId: null,
    });
    for (const date of ["2027-01-01", "2027-01-02", "2027-01-03"]) {
      await tarifs.definir({ tenantId: TENANT, logementId: LOGEMENT, date, prixCentimes: 10_000 });
    }
  });

  function synchroniserAvec(factory: () => FournisseurCanal | null, extra: {
    logements?: unknown;
    plans?: unknown;
  } = {}) {
    return new SynchroniserFournisseur(
      fournisseurs,
      reservations,
      blocages,
      tarifs,
      restrictions,
      new ImporterReservationsFournisseur(reservations, blocages),
      factory,
      extra.logements as never,
      extra.plans as never,
      tenants,
    );
  }

  const entree = (force = true) => ({
    tenantId: TENANT,
    logementId: LOGEMENT,
    maintenant: "2027-01-01",
    horizonJours: 3,
    force,
  });

  it("refuse un fournisseur sans clés serveur et journalise l'échec", async () => {
    await expect(synchroniserAvec(() => null).executer(entree())).rejects.toThrow(
      "clés serveur",
    );
    const affectation = await fournisseurs.trouverAffectation(TENANT, LOGEMENT);
    expect(affectation?.dernierStatut).toBe("erreur");
  });

  it("signale un identifiant de propriété externe manquant", async () => {
    await fournisseurs.affecter({
      tenantId: TENANT,
      logementId: LOGEMENT,
      fournisseurCode: "beds24",
      externalPropertyId: null,
      externalRoomTypeId: "123",
      externalRatePlanId: null,
    });
    const resultat = await synchroniserAvec(() => fournisseur).executer(entree());
    expect(resultat.statut).toBe("configuration_incomplete");
    expect(resultat.message).toContain("propriété externe");
  });

  it("lit le cutoff et le buffer du logement quand l'entrée les omet", async () => {
    const logement = {
      id: LOGEMENT,
      tenantId: TENANT,
      code: "LOG-1",
      nom: "Logement",
      cutoffJours: 2,
      bufferJours: 1,
      statut: "actif",
    };
    const resultat = await synchroniserAvec(() => fournisseur, {
      logements: { trouverParId: async () => logement },
    }).executer(entree());
    expect(resultat.statut).toBe("ok");
    expect(fournisseur.disponibilites.length).toBeGreaterThan(0);
  });

  it("déclare un fournisseur sans écriture de tarifs ni de restrictions", async () => {
    const sansEcriture = new FournisseurEspion("beds24");
    (sansEcriture as unknown as { capacites: Record<string, boolean> }).capacites = {
      ...sansEcriture.capacites,
      ecritureDisponibilites: true,
      ecritureTarifs: false,
      ecritureRestrictions: false,
    };
    await restrictions.enregistrer(TENANT, LOGEMENT, {
      date: "2027-01-02",
      sejourMin: 2,
      sejourMax: null,
      arriveeAutorisee: null,
      departAutorisee: null,
      stopSell: null,
    });
    const resultat = await synchroniserAvec(
      () => sansEcriture,
    ).executer(entree());
    expect(resultat.statut).toBe("partiel");
    expect(resultat.message).toContain("tarifs");
    expect(resultat.message).toContain("restrictions");
  });

  it("compte un échec de poussée et ouvre le disjoncteur", async () => {
    class PousseeEnPanne extends FournisseurEspion {
      override async pousserDisponibilites(): Promise<void> {
        throw new Error("quota dépassé");
      }
    }
    await expect(
      synchroniserAvec(() => new PousseeEnPanne("beds24")).executer(entree()),
    ).rejects.toThrow("quota dépassé");
    const affectation = await fournisseurs.trouverAffectation(TENANT, LOGEMENT);
    expect(affectation?.echecsConsecutifs).toBe(1);
  });

  it("poursuit la poussée quand l'état distant est illisible", async () => {
    class DeltaEnPanne extends FournisseurEspion {
      async lireDisponibilites(): Promise<DisponibiliteJour[]> {
        throw new Error("delta illisible");
      }
    }
    const resultat = await synchroniserAvec(() => new DeltaEnPanne("beds24")).executer(entree());
    expect(resultat.statut).toBe("ok");
    expect(resultat.message).toContain("État distant ARI illisible");
  });

  it("signale un import local en échec sans ouvrir de dates", async () => {
    fournisseur.reservations = [
      {
        externalId: "ext-1",
        externalPropertyId: "prop-1",
        reference: "ABC123",
        arrivee: "2027-01-02",
        depart: "2027-01-03",
        statut: "confirmee",
        clientNom: "Alice",
        clientEmail: null,
        montantCentimes: 10_000,
        devise: "EUR",
      },
    ];
    const resultat = await new SynchroniserFournisseur(
      fournisseurs,
      reservations,
      blocages,
      tarifs,
      restrictions,
      { executer: async () => { throw new Error("import cassé"); } } as unknown as ImporterReservationsFournisseur,
      () => fournisseur,
      undefined,
      undefined,
      tenants,
    ).executer(entree());
    expect(resultat.statut).toBe("partiel");
    expect(resultat.message).toContain("import cassé");
  });

  it("signale un plan tarifaire sans rate_plan_id", async () => {
    await fournisseurs.affecter({
      tenantId: TENANT,
      logementId: LOGEMENT,
      fournisseurCode: "channex",
      externalPropertyId: "prop-1",
      externalRoomTypeId: "room-1",
      externalRatePlanId: "rate-1",
    });
    const channex = new FournisseurEspion("channex");
    const planSansMapping = {
      id: "plan-2",
      tenantId: TENANT,
      logementId: LOGEMENT,
      nom: "Plan",
      code: "plan",
      externalRatePlanId: null,
      mode: "independant" as const,
      ajustementPourcentage: 0,
      heriteRestrictions: false,
      priorite: 0,
      actif: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const resultat = await synchroniserAvec(() => channex, {
      plans: { listerParLogement: async () => [planSansMapping] },
    }).executer(entree());
    expect(resultat.statut).toBe("partiel");
    expect(resultat.message).toContain("rate_plan_id");
  });
});
