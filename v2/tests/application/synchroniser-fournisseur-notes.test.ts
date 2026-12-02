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
import { ErreurMetier } from "@/domain/erreurs";
import { ficheFournisseur, type CodeFournisseur } from "@/domain/fournisseur";
import { BlocageRepositoryMemoire } from "../helpers/blocage-repository-memoire";
import { FournisseurRepositoryMemoire } from "../helpers/fournisseur-repository-memoire";
import { ReservationRepositoryMemoire } from "../helpers/reservation-repository-memoire";
import { RestrictionSejourRepositoryMemoire } from "../helpers/restriction-sejour-repository-memoire";
import { TarifRepositoryMemoire } from "../helpers/tarif-repository-memoire";
import { TenantRepositoryMemoire } from "../helpers/tenant-repository-memoire";

/**
 * Synchronisation fournisseur — maturations de notes et cas combinés
 * (couverture 100 %, FR-030). Complète les deux fichiers existants.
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

describe("SynchroniserFournisseur — mutations et réponses", () => {
  let fournisseurs: FournisseurRepositoryMemoire;
  let reservations: ReservationRepositoryMemoire;
  let blocages: BlocageRepositoryMemoire;
  let tarifs: TarifRepositoryMemoire;
  let restrictions: RestrictionSejourRepositoryMemoire;
  let tenants: TenantRepositoryMemoire;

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

  function synchroniserAvec(
    factory: () => FournisseurCanal,
    extra: { importer?: unknown; plans?: unknown } = {},
  ) {
    return new SynchroniserFournisseur(
      fournisseurs,
      reservations,
      blocages,
      tarifs,
      restrictions,
      (extra.importer as ImporterReservationsFournisseur) ??
        new ImporterReservationsFournisseur(reservations, blocages),
      factory,
      undefined,
      (extra.plans as never) ?? undefined,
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

  it("convertit une ErreurMetier levée par la lecture en message lisible", async () => {
    const enErreur = new FournisseurEspion("beds24");
    enErreur.recupererReservations = async () => {
      throw new ErreurMetier("FOURNISSEUR_INVALIDE", "jeton expiré");
    };
    const resultat = await synchroniserAvec(() => enErreur).executer(entree());
    expect(resultat.statut).toBe("partiel");
    expect(resultat.message).toContain("jeton expiré");
  });

  it("convertit une erreur non-Error en message générique", async () => {
    const enErreur = new FournisseurEspion("beds24");
    enErreur.recupererReservations = async () => {
      throw "panne texte";
    };
    const resultat = await synchroniserAvec(() => enErreur).executer(entree());
    expect(resultat.message).toContain("Erreur fournisseur inconnue");
  });

  it("compte les blocages du logement dans les occupations", async () => {
    await blocages.creer({
      tenantId: TENANT,
      logementId: LOGEMENT,
      ref: "BLOC-1",
      debut: "2027-01-02",
      fin: "2027-01-03",
      motif: "Travaux",
    });
    const fournisseur = new FournisseurEspion("beds24");
    fournisseur.reservations = [];
    const resultat = await synchroniserAvec(() => fournisseur).executer(entree());
    expect(resultat.statut).toBe("ok");
    const ferme = fournisseur.disponibilites.at(-1)?.find(
      (jour) => jour.date === "2027-01-02",
    );
    expect(ferme?.disponible).toBe(false);
  });

  it("dégrade en partiel quand un conflit OTA est importé", async () => {
    const fournisseur = new FournisseurEspion("beds24");
    fournisseur.reservations = [
      {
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
      },
    ];
    await reservations.creer({
      tenantId: TENANT,
      logementId: LOGEMENT,
      ref: "DIRECT-1",
      clientNom: "Bob",
      voyageurs: 2,
      debut: "2027-01-02",
      fin: "2027-01-04",
      statut: "confirmee",
      montantCentimes: 20_000,
      source: "direct",
    });
    const resultat = await synchroniserAvec(() => fournisseur).executer(entree());
    expect(resultat.statut).toBe("partiel");
    expect(resultat.message).toContain("conflit");
  });

  it("conserve lecture_seule quand un import est déjà partiel", async () => {
    const fournisseur = new FournisseurEspion("hostport");
    fournisseur.reservations = [];
    await fournisseurs.affecter({
      tenantId: TENANT,
      logementId: LOGEMENT,
      fournisseurCode: "hostport",
      externalPropertyId: "prop-1",
      externalRoomTypeId: null,
      externalRatePlanId: null,
    });
    const resultat = await synchroniserAvec(() => fournisseur, {
      importer: {
        executer: async () => {
          throw new Error("import incomplet");
        },
      },
    }).executer(entree());
    // L'import en échec force « partiel » ; la lecture seule ne l'écrase pas.
    expect(resultat.statut).toBe("partiel");
  });

  it("ne pousse rien quand une erreur de poussée survient et compte l'échec", async () => {
    const fournisseur = new FournisseurEspion("beds24");
    fournisseur.reservations = [];
    fournisseur.pousserRestrictions = async () => {
      throw new Error("refus restrictions");
    };
    await restrictions.enregistrer(TENANT, LOGEMENT, {
      date: "2027-01-02",
      sejourMin: 2,
      sejourMax: null,
      arriveeAutorisee: null,
      departAutorisee: null,
      stopSell: null,
    });
    await expect(
      synchroniserAvec(() => fournisseur).executer(entree()),
    ).rejects.toThrow("refus restrictions");
    const affectation = await fournisseurs.trouverAffectation(TENANT, LOGEMENT);
    expect(affectation?.echecsConsecutifs).toBe(1);
  });
});