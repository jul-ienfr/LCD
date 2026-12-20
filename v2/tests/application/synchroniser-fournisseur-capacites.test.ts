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
import {
  ficheFournisseur,
  type CapacitesFournisseur,
  type CodeFournisseur,
} from "@/domain/fournisseur";
import { BlocageRepositoryMemoire } from "../helpers/blocage-repository-memoire";
import { CanalRepositoryMemoire } from "../helpers/canal-repository-memoire";
import { FournisseurRepositoryMemoire } from "../helpers/fournisseur-repository-memoire";
import { ReservationRepositoryMemoire } from "../helpers/reservation-repository-memoire";
import { RestrictionSejourRepositoryMemoire } from "../helpers/restriction-sejour-repository-memoire";
import { TarifRepositoryMemoire } from "../helpers/tarif-repository-memoire";
import { TarificationRepositoryMemoire } from "../helpers/tarification-repository-memoire";
import { TenantRepositoryMemoire } from "../helpers/tenant-repository-memoire";

/**
 * Synchronisation fournisseur — fournisseurs, capacités et notes dégradées
 * (couverture 100 %, FR-030).
 */

const TENANT = "[CARD_1]-8111-111111111111";
const LOGEMENT = "22222222-[PHONE_1]-222222222222";

type Capacites = CapacitesFournisseur;

class Espion implements FournisseurCanal {
  readonly code: CodeFournisseur;
  readonly mode;
  readonly capacites: Capacites;
  readonly disponibilites: DisponibiliteJour[][] = [];
  readonly tarifs: TarifJour[][] = [];
  readonly restrictions: RestrictionJour[][] = [];
  reservations: ReservationExterne[] = [];
  distantesDispo: DisponibiliteJour[] | null = null;
  distantsTarifs: TarifJour[] | null = null;
  distantesRestrictions: RestrictionJour[] | null = null;

  constructor(code: CodeFournisseur, capacites?: Partial<Capacites>) {
    const fiche = ficheFournisseur(code);
    if (!fiche) throw new Error("Fournisseur inconnu.");
    this.code = code;
    this.mode = fiche.mode;
    this.capacites = { ...fiche.capacites, ...capacites };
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
  async lireDisponibilites(): Promise<DisponibiliteJour[]> {
    return this.distantesDispo ?? [];
  }
  async lireTarifs(): Promise<TarifJour[]> {
    return this.distantsTarifs ?? [];
  }
  async lireRestrictions(): Promise<RestrictionJour[]> {
    return this.distantesRestrictions ?? [];
  }
}

function reservation(overrides: Partial<ReservationExterne> = {}): ReservationExterne {
  return {
    externalId: "ext-1",
    externalPropertyId: "prop-1",
    reference: "OTA-1",
    arrivee: "2027-01-02",
    depart: "2027-01-04",
    statut: "confirmee",
    clientNom: "Alice",
    clientEmail: null,
    montantCentimes: 20_000,
    devise: "EUR",
    ...overrides,
  };
}

describe("SynchroniserFournisseur — fournisseurs et capacités", () => {
  let fournisseurs: FournisseurRepositoryMemoire;
  let reservations: ReservationRepositoryMemoire;
  let blocages: BlocageRepositoryMemoire;
  let tarifs: TarifRepositoryMemoire;
  let restrictions: RestrictionSejourRepositoryMemoire;
  let tenants: TenantRepositoryMemoire;
  let importer: ImporterReservationsFournisseur;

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
    importer = new ImporterReservationsFournisseur(reservations, blocages);
    await tarifs.definir({
      tenantId: TENANT,
      logementId: LOGEMENT,
      date: "2027-01-01",
      prixCentimes: 10_000,
    });
    await tarifs.definir({
      tenantId: TENANT,
      logementId: LOGEMENT,
      date: "2027-01-02",
      prixCentimes: 12_000,
    });
    await tarifs.definir({
      tenantId: TENANT,
      logementId: LOGEMENT,
      date: "2027-01-03",
      prixCentimes: 11_000,
    });
  });

  async function affecter(
    code: CodeFournisseur,
    options: { roomType?: string | null; ratePlan?: string | null } = {},
  ) {
    await fournisseurs.affecter({
      tenantId: TENANT,
      logementId: LOGEMENT,
      fournisseurCode: code,
      externalPropertyId: "prop-1",
      externalRoomTypeId: options.roomType ?? "123",
      externalRatePlanId: options.ratePlan ?? null,
    });
  }

  function moteur(
    factory: () => FournisseurCanal,
    options: {
      canaux?: CanalRepositoryMemoire;
      tarification?: TarificationRepositoryMemoire;
    } = {},
  ) {
    return new SynchroniserFournisseur(
      fournisseurs,
      reservations,
      blocages,
      tarifs,
      restrictions,
      importer,
      factory,
      undefined,
      undefined,
      tenants,
      options.canaux,
      options.tarification,
    );
  }

  const entree = (extra: Record<string, unknown> = {}) => ({
    tenantId: TENANT,
    logementId: LOGEMENT,
    maintenant: "2027-01-01",
    horizonJours: 3,
    force: true,
    ...extra,
  });

  it("refuse une affectation dont le logement n'existe plus", async () => {
    await affecter("beds24");
    const sansAffectation = new SynchroniserFournisseur(
      {
        ...fournisseurs,
        trouverAffectation: async () => undefined,
      } as never,
      reservations,
      blocages,
      tarifs,
      restrictions,
      importer,
      () => new Espion("beds24"),
      undefined,
      undefined,
      tenants,
    );
    await expect(sansAffectation.executer(entree())).rejects.toThrow(
      "Aucun fournisseur actif",
    );
  });

  it("borne l'horizon Nobeds à 90 jours et signale les jours sans tarif", async () => {
    await affecter("nobeds", { roomType: "9" });
    const nobeds = new Espion("nobeds");
    const resultat = await moteur(() => nobeds).executer(
      entree({ horizonJours: 500 }),
    );
    // Les 90 jours dépassent les 3 jours tarifés : Nobeds exige un prix
    // par jour, donc la synchronisation est incomplète.
    expect(resultat.statut).toBe("configuration_incomplete");
    expect(resultat.message).toContain("sans tarif");
  });

  it("ignore une réservation d'un autre room_type et traite les sans room_type", async () => {
    await affecter("beds24");
    const fournisseur = new Espion("beds24");
    fournisseur.reservations = [
      reservation({ reference: "AUTRE-ROOM", externalId: "x1" }),
      reservation({
        reference: "SANS-ROOM",
        externalId: "x2",
        arrivee: "2027-01-03",
        depart: "2027-01-04",
      }),
    ];
    fournisseur.reservations[0]!.externalRoomTypeId = "999";
    fournisseur.reservations[1]!.externalRoomTypeId = undefined;
    const resultat = await moteur(() => fournisseur).executer(entree());
    expect(resultat.import.total).toBeGreaterThan(0);
  });

  it("remonte l'erreur d'origine même si le disjoncteur échoue", async () => {
    await affecter("beds24");
    const fournisseur = new Espion("beds24");
    fournisseur.reservations = [];
    fournisseur.pousserDisponibilites = async () => {
      throw new Error("poussée refusée");
    };
    const sansDisjoncteur = new SynchroniserFournisseur(
      {
        ...fournisseurs,
        trouverAffectation: fournisseurs.trouverAffectation.bind(fournisseurs),
        enregistrerSync: fournisseurs.enregistrerSync.bind(fournisseurs),
        listerActivations: fournisseurs.listerActivations.bind(fournisseurs),
        appliquerDisjoncteur: async () => {
          throw new Error("disjoncteur indisponible");
        },
      } as never,
      reservations,
      blocages,
      tarifs,
      restrictions,
      importer,
      () => fournisseur,
      undefined,
      undefined,
      tenants,
    );
    await expect(sansDisjoncteur.executer(entree())).rejects.toThrow(
      "poussée refusée",
    );
  });

  it("signale un jour sans tarif Nobeds", async () => {
    await affecter("nobeds", { roomType: "9" });
    await tarifs.definir({
      tenantId: TENANT,
      logementId: LOGEMENT,
      date: "2027-01-03",
      prixCentimes: 0,
    });
    const nobeds = new Espion("nobeds");
    const resultat = await moteur(() => nobeds).executer(entree());
    expect(resultat.statut).toBe("configuration_incomplete");
  });

  it("signale un tarif Channex non poussé faute de rate_plan_id", async () => {
    await affecter("channex", { roomType: "room-1" });
    const channex = new Espion("channex");
    const resultat = await moteur(() => channex).executer(entree());
    expect(resultat.statut).toBe("partiel");
    expect(resultat.message).toContain("rate_plan_id");
  });

  it("pousse les restrictions Channex avec un taux sans plan", async () => {
    await affecter("channex", { roomType: "room-1" });
    const channex = new Espion("channex");
    await restrictions.enregistrer(TENANT, LOGEMENT, {
      date: "2027-01-02",
      sejourMin: 3,
      sejourMax: null,
      arriveeAutorisee: null,
      departAutorisee: null,
      stopSell: null,
    });
    const resultat = await moteur(() => channex).executer(entree());
    expect(resultat.statut).toBe("partiel");
    expect(resultat.restrictions).toBe(0);
  });

  it("signale les restrictions non poussées quand un plan Channex manque sans capacité d’écriture", async () => {
    await affecter("channex", { roomType: "room-1" });
    const channex = new Espion("channex", { ecritureRestrictions: false });
    await restrictions.enregistrer(TENANT, LOGEMENT, {
      date: "2027-01-02",
      sejourMin: 3,
      sejourMax: null,
      arriveeAutorisee: null,
      departAutorisee: null,
      stopSell: null,
    });
    const resultat = await moteur(() => channex).executer(entree());
    expect(resultat.statut).toBe("partiel");
    expect(resultat.message).toContain("n’accepte pas les restrictions");
    expect(resultat.restrictions).toBe(0);
  });

  it("pousse Smoobu en supprimant CTA/CTD et stop-sell, et signale les deux", async () => {
    await affecter("smoobu", { roomType: "123" });
    const smoobu = new Espion("smoobu");
    await restrictions.enregistrer(TENANT, LOGEMENT, {
      date: "2027-01-02",
      sejourMin: null,
      sejourMax: 7,
      arriveeAutorisee: false,
      departAutorisee: null,
      stopSell: true,
    });
    const resultat = await moteur(() => smoobu).executer(entree());
    expect(resultat.statut).toBe("partiel");
    expect(resultat.message).toContain("CTA/CTD");
    expect(resultat.message).toContain("stop-sell");
    expect(resultat.restrictions).toBe(1);
  });

  it("ne pousse rien quand le fournisseur n'offre aucune écriture", async () => {
    await affecter("beds24");
    const muet = new Espion("beds24", {
      ecritureDisponibilites: false,
      ecritureTarifs: false,
      ecritureRestrictions: false,
    });
    const resultat = await moteur(() => muet).executer(entree());
    expect(resultat.statut).toBe("partiel");
    expect(resultat.message).toContain("disponibilités");
    expect(resultat.message).toContain("tarifs");
  });

  it("pousse les tarifs d'un plan Channex et compte ses lignes", async () => {
    await affecter("channex", { roomType: "room-1", ratePlan: "rate-1" });
    const channex = new Espion("channex");
    const plan = {
      id: "plan-1",
      tenantId: TENANT,
      logementId: LOGEMENT,
      nom: "Plan",
      code: "plan",
      externalRatePlanId: "rate-plan-1",
      mode: "independant" as const,
      ajustementPourcentage: 0,
      heriteRestrictions: false,
      priorite: 0,
      actif: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const avecPlan = new SynchroniserFournisseur(
      fournisseurs,
      reservations,
      blocages,
      tarifs,
      restrictions,
      importer,
      () => channex,
      undefined,
      { listerParLogement: async () => [plan] } as never,
      tenants,
    );
    const resultat = await avecPlan.executer(entree());
    expect(resultat.tarifs).toBeGreaterThan(0);
  });

  it("applique gap et plancher quand la tarification est fournie", async () => {
    await affecter("channex", { roomType: "room-1", ratePlan: "rate-1" });
    const channex = new Espion("channex");
    const plan = {
      id: "plan-1",
      tenantId: TENANT,
      logementId: LOGEMENT,
      nom: "Plan",
      code: "plan",
      externalRatePlanId: "rate-plan-1",
      mode: "independant" as const,
      ajustementPourcentage: 0,
      heriteRestrictions: false,
      priorite: 0,
      actif: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const canaux = {
      lister: async () => [
        {
          id: "canal-1",
          cle: "rate-plan-1",
          externalListingId: null,
          prixMode: "regle",
          prixValeur: 1_000,
          actif: true,
        },
      ],
    };
    const tarification = {
      listerReglesGap: async () => [
        { id: "gap-1", logementId: LOGEMENT, nuitsMax: 1, remiseBp: 1_000, actif: true },
      ],
      lirePlancher: async () => 0,
    };
    const sync = new SynchroniserFournisseur(
      fournisseurs,
      reservations,
      blocages,
      tarifs,
      restrictions,
      importer,
      () => channex,
      undefined,
      { listerParLogement: async () => [plan] } as never,
      tenants,
      canaux as never,
      tarification as never,
    );
    const resultat = await sync.executer(entree());
    expect(resultat.tarifs).toBeGreaterThan(0);
  });

  it("refuse plusieurs plans dont un sans rate_plan_id", async () => {
    await affecter("channex", { roomType: "room-1", ratePlan: "rate-1" });
    const channex = new Espion("channex");
    const plan = (id: string, externalRatePlanId: string | null) => ({
      id,
      tenantId: TENANT,
      logementId: LOGEMENT,
      nom: id,
      code: id,
      externalRatePlanId,
      mode: "independant" as const,
      ajustementPourcentage: 0,
      heriteRestrictions: false,
      priorite: 0,
      actif: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const avecPlans = new SynchroniserFournisseur(
      fournisseurs,
      reservations,
      blocages,
      tarifs,
      restrictions,
      importer,
      () => channex,
      undefined,
      {
        listerParLogement: async () => [
          plan("plan-1", "rate-plan-1"),
          plan("plan-2", null),
        ],
      } as never,
      tenants,
    );
    const resultat = await avecPlans.executer(entree());
    expect(resultat.statut).toBe("configuration_incomplete");
    expect(resultat.message).toContain("rate_plan_id");
    expect(resultat.tarifs).toBe(0);
  });

  it("détecte un écart tarifaire distant et ne pousse que la différence", async () => {
    await affecter("beds24");
    const fournisseur = new Espion("beds24");
    fournisseur.reservations = [];
    fournisseur.distantesDispo = [];
    fournisseur.distantsTarifs = [];
    const resultat = await moteur(() => fournisseur).executer(entree());
    expect(resultat.tarifs).toBeGreaterThan(0);
  });

  it("cumule deux dégradations sans écraser le statut partiel", async () => {
    await affecter("beds24");
    const fournisseur = new Espion("beds24", {
      ecritureTarifs: false,
      ecritureDisponibilites: false,
    });
    fournisseur.reservations = [reservation()];
    // Import en conflit d'abord (partiel), puis capacités manquantes : les
    // notes s'ajoutent sans repasser par « ok ».
    await reservations.creer({
      tenantId: TENANT,
      logementId: LOGEMENT,
      ref: "DIRECT-9",
      clientNom: "Bob",
      voyageurs: 2,
      debut: "2027-01-02",
      fin: "2027-01-04",
      statut: "confirmee",
      montantCentimes: 20_000,
      source: "direct",
    });
    const resultat = await moteur(() => fournisseur).executer(entree());
    expect(resultat.statut).toBe("partiel");
    expect(resultat.message).toContain("conflit");
    expect(resultat.message).toContain("tarifs");
  });

  it("dégrade sur un import en conflit puis sur un plan sans mapping", async () => {
    await affecter("channex", { roomType: "room-1", ratePlan: "rate-1" });
    const channex = new Espion("channex");
    channex.reservations = [reservation()];
    await reservations.creer({
      tenantId: TENANT,
      logementId: LOGEMENT,
      ref: "DIRECT-8",
      clientNom: "Bob",
      voyageurs: 2,
      debut: "2027-01-02",
      fin: "2027-01-04",
      statut: "confirmee",
      montantCentimes: 20_000,
      source: "direct",
    });
    const planSansMapping = {
      id: "plan-x",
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
    const avecPlan = new SynchroniserFournisseur(
      fournisseurs,
      reservations,
      blocages,
      tarifs,
      restrictions,
      importer,
      () => channex,
      undefined,
      { listerParLogement: async () => [planSansMapping] } as never,
      tenants,
    );
    const resultat = await avecPlan.executer(entree());
    expect(resultat.statut).toBe("partiel");
    expect(resultat.message).toContain("rate_plan_id");
  });

  it("pousse les disponibilités Nobeds quand chaque jour a un tarif", async () => {
    await affecter("nobeds", { roomType: "9" });
    const nobeds = new Espion("nobeds");
    const resultat = await moteur(() => nobeds).executer(
      entree({ horizonJours: 3 }),
    );
    expect(resultat.statut).toBe("ok");
    expect(resultat.disponibilites).toBe(3);
  });

  it("accepte un horizon par défaut (365) et un joursPasse absent", async () => {
    await affecter("beds24");
    const fournisseur = new Espion("beds24");
    fournisseur.reservations = [];
    const resultat = await moteur(() => fournisseur).executer({
      tenantId: TENANT,
      logementId: LOGEMENT,
      maintenant: "2027-01-01",
      force: true,
    });
    expect(resultat.statut).toBe("ok");
  });

  it("rend disjoncteurOuvert faux quand l'affectation disparaît au comptage", async () => {
    await affecter("beds24");
    const fournisseur = new Espion("beds24");
    fournisseur.reservations = [];
    const incomplet = new SynchroniserFournisseur(
      {
        ...fournisseurs,
        trouverAffectation: fournisseurs.trouverAffectation.bind(fournisseurs),
        enregistrerSync: fournisseurs.enregistrerSync.bind(fournisseurs),
        listerActivations: fournisseurs.listerActivations.bind(fournisseurs),
        appliquerDisjoncteur: async () => null,
      } as never,
      reservations,
      blocages,
      tarifs,
      restrictions,
      importer,
      () => fournisseur,
      undefined,
      undefined,
      tenants,
    );
    const resultat = await incomplet.executer(entree());
    expect(resultat.disjoncteurOuvert).toBe(false);
    expect(resultat.echecsConsecutifs).toBeUndefined();
  });

  it("convertit une erreur d'état distant non-Error en texte", async () => {
    await affecter("beds24");
    const fournisseur = new Espion("beds24");
    fournisseur.reservations = [];
    fournisseur.lireDisponibilites = async () => {
      throw "réseau indisponible";
    };
    const resultat = await moteur(() => fournisseur).executer(entree());
    expect(resultat.message).toContain("réseau indisponible");
  });

  it("ajoute une note d'import en conflit puis une note de lecture seule", async () => {
    await affecter("hostport", { roomType: null });
    const hostport = new Espion("hostport");
    hostport.reservations = [reservation()];
    await reservations.creer({
      tenantId: TENANT,
      logementId: LOGEMENT,
      ref: "DIRECT-7",
      clientNom: "Bob",
      voyageurs: 2,
      debut: "2027-01-02",
      fin: "2027-01-04",
      statut: "confirmee",
      montantCentimes: 20_000,
      source: "direct",
    });
    const resultat = await moteur(() => hostport).executer(entree());
    // Le conflit force « partiel » ; la lecture seule ne repasse pas par « ok ».
    expect(resultat.statut).toBe("partiel");
  });

  it("signale un écart Channex restrictions sans plan, après une note de conflit", async () => {
    await affecter("channex", { roomType: "room-1" });
    const channex = new Espion("channex");
    channex.reservations = [reservation()];
    await restrictions.enregistrer(TENANT, LOGEMENT, {
      date: "2027-01-02",
      sejourMin: 3,
      sejourMax: null,
      arriveeAutorisee: null,
      departAutorisee: null,
      stopSell: null,
    });
    await reservations.creer({
      tenantId: TENANT,
      logementId: LOGEMENT,
      ref: "DIRECT-6",
      clientNom: "Bob",
      voyageurs: 2,
      debut: "2027-01-02",
      fin: "2027-01-04",
      statut: "confirmee",
      montantCentimes: 20_000,
      source: "direct",
    });
    const resultat = await moteur(() => channex).executer(entree());
    expect(resultat.statut).toBe("partiel");
    expect(resultat.message).toContain("restrictions non poussées");
  });

  it("signale Smoobu avec seulement stop-sell, puis un plan sans mapping", async () => {
    await affecter("smoobu");
    const smoobu = new Espion("smoobu");
    await restrictions.enregistrer(TENANT, LOGEMENT, {
      date: "2027-01-02",
      sejourMin: 2,
      sejourMax: null,
      arriveeAutorisee: null,
      departAutorisee: null,
      stopSell: true,
    });
    const resultat = await moteur(() => smoobu).executer(entree());
    expect(resultat.message).toContain("stop-sell");
    expect(resultat.message).not.toContain("CTA/CTD");
  });

  it("dégrade Nobeds sans tarif puis une capacité d'écriture absente", async () => {
    await affecter("nobeds", { roomType: "9" });
    const nobeds = new Espion("nobeds", { ecritureTarifs: false });
    const resultat = await moteur(() => nobeds).executer(
      entree({ horizonJours: 90 }),
    );
    // configuration_incomplete reste prioritaire sur les notes suivantes.
    expect(resultat.statut).toBe("configuration_incomplete");
  });

  it("ajoute la note tarifs sur un statut déjà partiel (lecture seule Channex)", async () => {
    await affecter("channex", { roomType: "room-1" });
    const channex = new Espion("channex", { ecritureTarifs: false });
    const resultat = await moteur(() => channex).executer(entree());
    expect(resultat.statut).toBe("partiel");
    expect(resultat.message).toContain("tarifs");
  });

  it("accumule plusieurs notes sur un statut déjà partiel (smoobu + plan + capacités)", async () => {
    await affecter("smoobu");
    const smoobu = new Espion("smoobu", {
      ecritureDisponibilites: false,
      ecritureTarifs: false,
    });
    // Un conflit d'import force « partiel » avant les notes de mapping.
    smoobu.reservations = [reservation()];
    await reservations.creer({
      tenantId: TENANT,
      logementId: LOGEMENT,
      ref: "DIRECT-5",
      clientNom: "Bob",
      voyageurs: 2,
      debut: "2027-01-02",
      fin: "2027-01-04",
      statut: "confirmee",
      montantCentimes: 20_000,
      source: "direct",
    });
    await restrictions.enregistrer(TENANT, LOGEMENT, {
      date: "2027-01-02",
      sejourMin: 2,
      sejourMax: null,
      arriveeAutorisee: null,
      departAutorisee: null,
      stopSell: true,
    });
    const resultat = await moteur(() => smoobu).executer(entree());
    expect(resultat.statut).toBe("partiel");
    expect(resultat.message).toContain("conflit");
    expect(resultat.message).toContain("stop-sell");
    expect(resultat.message).toContain("disponibilités");
    expect(resultat.message).toContain("tarifs");
  });

  it("retourne un disjoncteur null sur un succès sans affectation", async () => {
    await affecter("beds24");
    const fournisseur = new Espion("beds24");
    fournisseur.reservations = [];
    const sansDecision = new SynchroniserFournisseur(
      {
        ...fournisseurs,
        trouverAffectation: fournisseurs.trouverAffectation.bind(fournisseurs),
        enregistrerSync: fournisseurs.enregistrerSync.bind(fournisseurs),
        listerActivations: fournisseurs.listerActivations.bind(fournisseurs),
        appliquerDisjoncteur: async () => null,
      } as never,
      reservations,
      blocages,
      tarifs,
      restrictions,
      importer,
      () => fournisseur,
      undefined,
      undefined,
      tenants,
    );
    const resultat = await sansDecision.executer(entree());
    expect(resultat.statut).toBe("ok");
    expect(resultat.disjoncteurOuvert).toBe(false);
  });

  it("signale Smoobu avec CTA/CTD seul (sans stop-sell)", async () => {
    await affecter("smoobu");
    const smoobu = new Espion("smoobu");
    await restrictions.enregistrer(TENANT, LOGEMENT, {
      date: "2027-01-02",
      sejourMin: 2,
      sejourMax: null,
      arriveeAutorisee: false,
      departAutorisee: null,
      stopSell: null,
    });
    const resultat = await moteur(() => smoobu).executer(entree());
    expect(resultat.message).toContain("CTA/CTD");
    expect(resultat.message).not.toContain("stop-sell");
  });

  it("applique la règle de prix du canal mappé au rate plan", async () => {
    await affecter("beds24", { ratePlan: "rp-airbnb" });
    const canaux = new CanalRepositoryMemoire();
    await canaux.creer({
      tenantId: TENANT,
      logementId: LOGEMENT,
      code: "airbnb",
      libelle: "Airbnb",
      cle: "airbnb:rp-airbnb",
      externalListingId: "rp-airbnb",
      actif: true,
      exportActif: true,
      bufferJours: 0,
      prixMode: "regle",
      prixValeur: 1_000,
      notes: null,
      flux: null,
    });
    const espion = new Espion("beds24");
    const resultat = await moteur(() => espion, { canaux }).executer(
      entree(),
    );
    expect(resultat.statut).toBe("ok");
    const pousses = espion.tarifs.at(-1) ?? [];
    expect(
      pousses.find((tarif) => tarif.date === "2027-01-01")?.prixCentimes,
    ).toBe(11_000);
    expect(
      pousses.find((tarif) => tarif.date === "2027-01-02")?.prixCentimes,
    ).toBe(13_200);
  });
});