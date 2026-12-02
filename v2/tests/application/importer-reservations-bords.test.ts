import { beforeEach, describe, expect, it } from "vitest";
import { ImporterReservationsFournisseur } from "@/application/use-cases/importer-reservations-fournisseur";
import type { ReservationExterne } from "@/application/ports/fournisseur-canal";
import { BlocageRepositoryMemoire } from "../helpers/blocage-repository-memoire";
import { ReservationRepositoryMemoire } from "../helpers/reservation-repository-memoire";

/**
 * Import des réservations fournisseur — cas limites (couverture 100 %,
 * FR-030) : statuts OTA, conflits de référence, annulations jamais importées,
 * déplacements et collisions concurrentes.
 */

const TENANT = "[CARD_1]-8111-111111111111";
const LOGEMENT = "22222222-[PHONE_1]-222222222222";

function externe(surcharge: Partial<ReservationExterne> = {}): ReservationExterne {
  return {
    externalId: "ext-1",
    externalPropertyId: "prop-1",
    reference: "ABC123",
    arrivee: "2027-01-10",
    depart: "2027-01-13",
    statut: "confirmee",
    clientNom: "Alice Martin",
    clientEmail: "[EMAIL_4]",
    montantCentimes: 45000,
    devise: "EUR",
    ...surcharge,
  };
}

describe("Import réservations fournisseur — cas limites", () => {
  let reservations: ReservationRepositoryMemoire;
  let blocages: BlocageRepositoryMemoire;
  let importer: ImporterReservationsFournisseur;

  beforeEach(() => {
    reservations = new ReservationRepositoryMemoire();
    blocages = new BlocageRepositoryMemoire();
    importer = new ImporterReservationsFournisseur(reservations, blocages);
  });

  const executer = (
    liste: ReservationExterne[],
    options: { roomType?: string | null; code?: "beds24" | "channex" } = {},
  ) =>
    importer.executer({
      tenantId: TENANT,
      logementId: LOGEMENT,
      fournisseurCode: options.code ?? "beds24",
      externalPropertyId: "prop-1",
      externalRoomTypeId: options.roomType ?? null,
      reservations: liste,
    });

  async function creerLocale(ref: string, source = "fournisseur:beds24", debut = "2027-03-01") {
    return reservations.creer({
      tenantId: TENANT,
      logementId: LOGEMENT,
      ref,
      clientNom: "Local",
      voyageurs: 2,
      debut,
      fin: "2027-03-05",
      statut: "confirmee",
      montantCentimes: 1000,
      source,
    });
  }

  it("ignore un événement sans identifiant externe", async () => {
    const resultat = await executer([externe({ externalId: "" })]);
    expect(resultat.ignores).toBe(1);
    expect(resultat.details[0]?.resultat).toBe("ignore");
  });

  it("ignore une réservation d'une autre chambre quand une chambre est précisée", async () => {
    const resultat = await executer(
      [externe({ externalRoomTypeId: "999" })],
      { roomType: "123" },
    );
    expect(resultat.ignores).toBe(1);
    expect(resultat.details).toHaveLength(0);
  });

  it("importe une réservation sans chambre quand la cible en exige une", async () => {
    const resultat = await executer(
      [externe({ externalRoomTypeId: undefined })],
      { roomType: "123" },
    );
    expect(resultat.crees).toBe(1);
  });

  it("signale un conflit quand la référence appartient à une autre source", async () => {
    await creerLocale("fournisseur:beds24:ext-1", "import-ics");
    const resultat = await executer([externe()]);
    expect(resultat.conflits).toBe(1);
    expect(resultat.details[0]?.message).toContain("autre source");
  });

  it("signale un conflit quand la référence appartient à un autre logement", async () => {
    await reservations.creer({
      tenantId: TENANT,
      logementId: "autre-logement",
      ref: "fournisseur:beds24:ext-1",
      clientNom: "Local",
      voyageurs: 2,
      debut: "2027-03-01",
      fin: "2027-03-05",
      statut: "confirmee",
      montantCentimes: 1000,
      source: "fournisseur:beds24",
    });
    const resultat = await executer([externe()]);
    expect(resultat.conflits).toBe(1);
  });

  it("annule une réservation existante puis la laisse annulée", async () => {
    await executer([externe()]);
    const annulee = await executer([
      externe({ statut: "annulee", arrivee: "2027-01-10", depart: "2027-01-13" }),
    ]);
    expect(annulee.annules).toBe(1);
    const deja = await executer([externe({ statut: "annulee" })]);
    expect(deja.deja).toBe(1);
  });

  it("importe une réservation en attente comme brouillon", async () => {
    const resultat = await executer([externe({ statut: "en_attente" })]);
    expect(resultat.crees).toBe(1);
    expect(reservations.rows[0]?.statut).toBe("brouillon");
  });

  it("refuse un déplacement vers un blocage local", async () => {
    await executer([externe()]);
    await blocages.creer({
      tenantId: TENANT,
      logementId: LOGEMENT,
      ref: "BLOC-1",
      debut: "2027-01-11",
      fin: "2027-01-14",
      motif: "Travaux",
    });
    const resultat = await executer([
      externe({ arrivee: "2027-01-11", depart: "2027-01-14" }),
    ]);
    expect(resultat.conflits).toBe(1);
    expect(resultat.details[0]?.message).toContain("blocage local");
  });

  it("ignore l'annulation d'une réservation jamais importée", async () => {
    const resultat = await executer([externe({ statut: "annulee" })]);
    expect(resultat.ignores).toBe(1);
    expect(resultat.details[0]?.message).toContain("jamais importée");
  });

  it("dédoublonne par la référence OTA déjà présente", async () => {
    await reservations.creer({
      tenantId: TENANT,
      logementId: LOGEMENT,
      ref: "ABC123",
      clientNom: "Local",
      voyageurs: 2,
      debut: "2027-02-01",
      fin: "2027-02-05",
      statut: "confirmee",
      montantCentimes: 1000,
      source: "import-ics",
    });
    const resultat = await executer([externe()]);
    expect(resultat.deja).toBe(1);
    expect(resultat.details[0]?.message).toContain("ABC123");
  });

  it("refuse une création qui chevauche une réservation locale", async () => {
    await creerLocale("LOCAL-1", "direct", "2027-01-11");
    const resultat = await executer([externe()]);
    expect(resultat.conflits).toBe(1);
    expect(resultat.details[0]?.message).toContain("Chevauche");
  });

  it("refuse une création qui chevauche un blocage local", async () => {
    await blocages.creer({
      tenantId: TENANT,
      logementId: LOGEMENT,
      ref: "BLOC-2",
      debut: "2027-01-11",
      fin: "2027-01-14",
      motif: "Travaux",
    });
    const resultat = await executer([externe()]);
    expect(resultat.conflits).toBe(1);
    expect(resultat.details[0]?.message).toContain("blocage local");
  });

  it("compte « déjà » quand la création entre en collision concurrente", async () => {
    const concurrent = new ImporterReservationsFournisseur(
      {
        ...reservations,
        trouverParRef: async () => null,
        trouverParReference: async () => null,
        listerChevauchements: async () => [],
        creer: async () => {
          const erreur = new Error("doublon") as Error & { code: string };
          erreur.code = "23505";
          throw erreur;
        },
      } as never,
      blocages,
    );
    const resultat = await concurrent.executer({
      tenantId: TENANT,
      logementId: LOGEMENT,
      fournisseurCode: "beds24",
      externalPropertyId: "prop-1",
      reservations: [externe()],
    });
    expect(resultat.deja).toBe(1);
    expect(resultat.details[0]?.message).toContain("concurrente");
  });

  it("remonte une erreur de création qui n'est pas une collision", async () => {
    const enPanne = new ImporterReservationsFournisseur(
      {
        ...reservations,
        trouverParRef: async () => null,
        trouverParReference: async () => null,
        listerChevauchements: async () => [],
        creer: async () => {
          throw new Error("disque plein");
        },
      } as never,
      blocages,
    );
    await expect(
      enPanne.executer({
        tenantId: TENANT,
        logementId: LOGEMENT,
        fournisseurCode: "beds24",
        externalPropertyId: "prop-1",
        reservations: [externe()],
      }),
    ).rejects.toThrow("disque plein");
  });

  it("utilise un nom par défaut et un montant nul quand le payload les omet", async () => {
    const resultat = await executer([
      externe({ clientNom: null, clientEmail: null, montantCentimes: null }),
    ]);
    expect(resultat.crees).toBe(1);
    expect(reservations.rows[0]?.clientNom).toBe("Réservation OTA");
    expect(reservations.rows[0]?.montantCentimes).toBe(0);
  });

  it("considère identique une réservation sans nom ni e-mail des deux côtés", async () => {
    await reservations.creer({
      tenantId: TENANT,
      logementId: LOGEMENT,
      ref: "fournisseur:beds24:ext-1",
      clientNom: undefined,
      voyageurs: 1,
      debut: "2027-01-10",
      fin: "2027-01-13",
      statut: "confirmee",
      montantCentimes: 45_000,
      source: "fournisseur:beds24",
    });
    const resultat = await executer([
      externe({ clientNom: undefined, clientEmail: undefined }),
    ]);
    expect(resultat.deja).toBe(1);
  });

  it("crée une réservation sans référence OTA (pas de dédoublonnage possible)", async () => {
    const resultat = await executer([externe({ reference: undefined })]);
    expect(resultat.crees).toBe(1);
  });
});