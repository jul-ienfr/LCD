import {
  ajouterJours,
  decalerMois,
  joursDuMois,
  moisCourant,
  moisValide,
} from "@/domain/calendrier";
import { LIBELLES_MODE_PAIEMENT, totalPaiements } from "@/domain/paiement";
import { filtrerParPerimetre } from "@/domain/perimetre";
import { DrizzleFactureRepository } from "@/infrastructure/db/repositories/facture-repository";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { DrizzlePaiementRepository } from "@/infrastructure/db/repositories/paiement-repository";
import { DrizzleReservationRepository } from "@/infrastructure/db/repositories/reservation-repository";
import { traductionsCompta } from "@/lib/i18n-compta";
import { formaterEuros } from "@/lib/format";
import { perimetreDeSession } from "@/lib/server/perimetre";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import type { PageServerLoad } from "./$types";
import { langueRequete } from "@/lib/server/langue";
import { resoudreFiltreZone } from "@/lib/server/filtre-zone";
import { traductionsZones } from "@/lib/i18n-zones";
import { traductionsNavigation } from "@/lib/i18n-nav";
import { formaterMessage as tf } from "@/lib/i18n/message";
import { formaterAvecOptions } from "@/lib/i18n/formater";

export const load: PageServerLoad = async (event) => {
  const langue = langueRequete(event);

  const tz = traductionsZones(langue);
  const tNav = traductionsNavigation(langue);
  const session = requireRole(event, ["admin", "hote", "comptable"]);
  const tenantId = tenantIdDeSession(session);
  const moisParam = event.url.searchParams.get("mois");
  const mois = moisParam && moisValide(moisParam) ? moisParam : moisCourant();
  const jours = joursDuMois(mois);
  const premier = jours[0]!;
  const dernier = jours[jours.length - 1]!;
  const { zones, zoneId } = await resoudreFiltreZone(event.url, tenantId);
  const suffixeZone = zoneId ? `&zone=${encodeURIComponent(zoneId)}` : "";

  const [logementsBruts, reservationsBrutes, facturesBrutes, paiementsBruts] =
    await Promise.all([
      new DrizzleLogementRepository().listerParTenant(tenantId, zoneId),
      new DrizzleReservationRepository().listerParMois(
        tenantId,
        premier,
        ajouterJours(dernier, 1),
        zoneId,
      ),
      new DrizzleFactureRepository().listerParMois(
        tenantId,
        premier,
        dernier,
        zoneId,
      ),
      new DrizzlePaiementRepository().listerParMois(
        tenantId,
        premier,
        dernier,
        zoneId,
      ),
    ]);

  // Compta d'un compte restreint : uniquement ses logements. Les paquets
  // agrégés du tenant sont filtrés après lecture, jamais élargis par l'URL.
  const perimetre = await perimetreDeSession(session, tenantId);
  const logements = filtrerParPerimetre(perimetre, logementsBruts);
  const ids = new Set(logements.map((logement) => logement.id));
  const reservations = reservationsBrutes.filter((reservation) =>
    ids.has(reservation.logementId),
  );
  const factures = facturesBrutes.filter((facture) =>
    ids.has(facture.logementId),
  );
  const paiements = paiementsBruts.filter((paiement) => {
    if (paiement.factureId) {
      return factures.some((facture) => facture.id === paiement.factureId);
    }
    // Paiement rattaché à une réservation sans facture : il suit le logement.
    if (paiement.reservationId) {
      return reservations.some(
        (reservation) => reservation.id === paiement.reservationId,
      );
    }
    return false;
  });

  const caReservations = reservations
    .filter((reservation) => reservation.statut !== "annulee")
    .reduce((total, reservation) => total + reservation.montantCentimes, 0);
  const ht = factures.reduce((total, facture) => total + facture.montantHtCentimes, 0);
  const tva = factures.reduce((total, facture) => total + facture.tvaCentimes, 0);
  const taxe = factures.reduce((total, facture) => total + facture.taxeSejourCentimes, 0);
  const ttc = factures.reduce((total, facture) => total + facture.montantTtcCentimes, 0);
  const encaisse = totalPaiements(paiements);
  const parFacture = new Map(factures.map((facture) => [facture.id, facture]));
  const t = traductionsCompta(langue);
  const moisLibelle = formaterAvecOptions(new Date(`${mois}-01T12:00:00Z`), langue, { month: "long", year: "numeric" });

  return { tz, tNav,
    t,
    langue,
    mois,
    zones,
    zone: zoneId ?? "",
    suffixeZone,
    role: session.user.role,
    moisLibelle,
    precedent: `/hote/compta?mois=${decalerMois(mois, -1)}${suffixeZone}`,
    suivant: `/hote/compta?mois=${decalerMois(mois, 1)}${suffixeZone}`,
    courant: `/hote/compta?mois=${moisCourant()}${suffixeZone}`,
    kpis: [
      { libelle: t.kpiCa, valeur: formaterEuros(caReservations), note: tf(t.sejours, { n: reservations.length }, langueRequete(event)) },
      { libelle: t.kpiHt, valeur: formaterEuros(ht), note: tf(t.nbFactures, { n: factures.length }, langueRequete(event)) },
      {
        libelle: t.kpiTva,
        valeur: formaterEuros(tva + taxe),
        note: tf(t.tvaEtTaxe, { tva: formaterEuros(tva), taxe: formaterEuros(taxe) }, langueRequete(event)),
      },
      { libelle: t.kpiTtc, valeur: formaterEuros(ttc), note: t.horsCa },
      {
        libelle: t.kpiEncaisse,
        valeur: formaterEuros(encaisse),
        note: tf(t.nbPaiements, { n: paiements.length }, langueRequete(event)),
      },
    ],
    parLogement: logements.map((logement) => {
      const resas = reservations.filter((reservation) => reservation.logementId === logement.id);
      const facts = factures.filter((facture) => facture.logementId === logement.id);
      return {
        id: logement.id,
        nom: logement.nom,
        code: logement.code,
        sejours: resas.length,
        ca: formaterEuros(
          resas
            .filter((reservation) => reservation.statut !== "annulee")
            .reduce((total, reservation) => total + reservation.montantCentimes, 0),
        ),
        factures: facts.length,
        ttc: formaterEuros(
          facts.reduce((total, facture) => total + facture.montantTtcCentimes, 0),
        ),
      };
    }),
    paiements: paiements.map((paiement) => {
      const facture = parFacture.get(paiement.factureId ?? "");
      return {
        id: paiement.id,
        date: paiement.datePaiement,
        factureId: facture?.id ?? null,
        numero: facture?.numero ?? paiement.factureId,
        mode: LIBELLES_MODE_PAIEMENT[paiement.mode],
        reference: paiement.reference ?? paiement.ref,
        montant: formaterEuros(paiement.montantCentimes),
      };
    }),
  };
};
