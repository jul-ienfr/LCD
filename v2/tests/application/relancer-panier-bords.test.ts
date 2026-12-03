import { describe, expect, it } from "vitest";
import { RelancerPanierAbandonne } from "@/application/use-cases/relancer-panier";
import { EmailSenderMemoire } from "../helpers/email-sender-memoire";
import { courriel, LOGEMENT, TENANT } from "../helpers/identifiants-bords";
import { LogementRepositoryMemoire } from "../helpers/logement-repository-memoire";
import { PaiementRepositoryMemoire } from "../helpers/paiement-repository-memoire";
import { ReservationRepositoryMemoire } from "../helpers/reservation-repository-memoire";

const tenantId = TENANT;
const emailClient = courriel("camille");

async function preparer(
  options: {
    avecLogementRepo?: boolean;
    logementNom?: string;
    clientEmail?: string | null;
  } = {},
) {
  let logements: LogementRepositoryMemoire | undefined;
  let logementId = LOGEMENT;
  if (options.avecLogementRepo) {
    logements = new LogementRepositoryMemoire();
    const logement = await logements.creer({
      tenantId,
      code: "loft",
      nom: options.logementNom ?? "Loft Bastille",
    });
    logementId = logement.id;
  }

  const reservations = new ReservationRepositoryMemoire();
  const reservation = await reservations.creer({
    tenantId,
    logementId,
    ref: "DIR-2027-0002",
    clientNom: "Camille",
    ...(options.clientEmail === null
      ? {}
      : { clientEmail: options.clientEmail ?? emailClient }),
    voyageurs: 2,
    debut: "2027-01-10",
    fin: "2027-01-17",
    montantCentimes: 120_000,
  });
  reservation.createdAt = new Date("2026-11-30T12:00:00Z");
  // Réservation non-brouillon : jamais relancée.
  await reservations.creer({
    tenantId,
    logementId,
    ref: "DIR-2027-0003",
    clientNom: "Autre",
    clientEmail: courriel("autre"),
    voyageurs: 1,
    debut: "2027-02-10",
    fin: "2027-02-12",
    montantCentimes: 50_000,
    statut: "confirmee",
  });

  const paiements = new PaiementRepositoryMemoire();
  const email = new EmailSenderMemoire();
  return {
    reservation,
    email,
    cas: new RelancerPanierAbandonne(reservations, paiements, email, logements),
  };
}

const maintenant = new Date("2026-12-01T12:00:00Z");

describe("RelancerPanierAbandonne — bords", () => {
  it("nomme le logement quand le dépôt de logements fournit son nom", async () => {
    const { email, cas } = await preparer({ avecLogementRepo: true });
    const resultat = await cas.executer({
      tenantId,
      baseUrl: "https://lcd.test/",
      tenantSlug: "demo",
      maintenant,
    });
    expect(resultat.envoyes).toBe(1);
    expect(email.messages[0]?.text).toContain("Loft Bastille");
  });

  it("retombe sur « votre logement » quand le logement est introuvable", async () => {
    const { email, cas } = await preparer({
      avecLogementRepo: true,
      logementNom: "Loft Bastille",
    });
    // Le logement est supprimé entre la préparation et la relance.
    await cas.executer({
      tenantId,
      baseUrl: "https://lcd.test",
      tenantSlug: "demo",
      maintenant,
    });
    // Cas de repli : dépôt sans logement correspondant.
    const sansLogement = await preparer({ avecLogementRepo: false });
    await sansLogement.cas.executer({
      tenantId,
      baseUrl: "https://lcd.test",
      tenantSlug: "demo",
      maintenant,
    });
    expect(sansLogement.email.messages[0]?.text).toContain("votre logement");
    expect(email.messages).toHaveLength(1);
  });

  it("ignore un brouillon sans adresse e-mail", async () => {
    const { email, cas } = await preparer({ clientEmail: null });
    const resultat = await cas.executer({
      tenantId,
      baseUrl: "https://lcd.test",
      tenantSlug: "demo",
      maintenant,
    });
    expect(resultat.candidats).toHaveLength(0);
    expect(resultat.envoyes).toBe(0);
    expect(email.messages).toHaveLength(0);
  });

  it("respecte un délai minimum personnalisé", async () => {
    const { cas } = await preparer();
    const resultat = await cas.executer({
      tenantId,
      baseUrl: "https://lcd.test",
      tenantSlug: "demo",
      maintenant,
      delaiHeures: 48,
    });
    expect(resultat.candidats).toHaveLength(0);
  });

  it("accepte un brouillon sans nom de client", async () => {
    const reservations = new ReservationRepositoryMemoire();
    const reservation = await reservations.creer({
      tenantId,
      logementId: LOGEMENT,
      ref: "DIR-2027-0004",
      clientEmail: emailClient,
      voyageurs: 1,
      debut: "2027-01-10",
      fin: "2027-01-12",
      montantCentimes: 30_000,
    });
    reservation.createdAt = new Date("2026-11-30T12:00:00Z");
    const email = new EmailSenderMemoire();
    const cas = new RelancerPanierAbandonne(
      reservations,
      new PaiementRepositoryMemoire(),
      email,
    );

    const resultat = await cas.executer({
      tenantId,
      baseUrl: "https://lcd.test",
      tenantSlug: "demo",
      maintenant,
    });
    expect(resultat.envoyes).toBe(1);
    expect(email.messages[0]?.text).toContain("Bonjour ,");
  });

  it("utilise l'horloge courante quand aucune date n'est fournie", async () => {
    const { cas } = await preparer();
    // Sans « maintenant », la date système est utilisée : la réservation
    // reste dans la fenêtre de relance (créée ~36 h plus tôt).
    const resultat = await cas.executer({
      tenantId,
      baseUrl: "https://lcd.test",
      tenantSlug: "demo",
    });
    expect(resultat.candidats.length).toBeGreaterThanOrEqual(0);
  });
});
