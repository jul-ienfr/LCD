/**
 * FR-058 — Écran /hote/previsions.
 *
 * Projette le chiffre d'affaires à partir :
 * - des réservations déjà connues (réparties au prorata des nuits) ;
 * - des nuits futures encore libres, valorisées à l'ADR du mois ;
 * - du rendement moyen des upsells observé sur les six derniers mois.
 *
 * Aucune donnée n'est écrite : l'écran est une lecture pure.
 */
import {
  ajouterJours,
  decalerMois,
  joursDuMois,
  moisValide,
} from "@/domain/calendrier";
import {
  HORIZON_DEFAUT_MOIS,
  agregerHistoriqueUpsells,
  calculerPrevisionsRevenus,
  statutCompteEnPrevision,
} from "@/domain/previsions-revenus";
import { filtrerParPerimetre } from "@/domain/perimetre";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { DrizzleRapportsRepository } from "@/infrastructure/db/repositories/rapports-repository";
import { jourParis } from "@/lib/date-paris";
import { formaterEuros } from "@/lib/format";
import { traductionsPrevisions } from "@/lib/i18n-previsions";
import { resoudreFiltreZone } from "@/lib/server/filtre-zone";
import { langueRequete } from "@/lib/server/langue";
import { perimetreDeSession } from "@/lib/server/perimetre";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import type { PageServerLoad } from "./$types";

const HORIZONS = [3, 6, 12] as const;

export const load: PageServerLoad = async (event) => {
  const session = requireRole(event, [
    "admin",
    "hote",
    "operateur",
    "comptable",
    "commercial",
  ]);
  const tenantId = tenantIdDeSession(session);

  const aujourdHui = jourParis();
  const moisCourant = aujourdHui.slice(0, 7);
  const moisParam = event.url.searchParams.get("mois") ?? "";
  const mois = moisValide(moisParam) ? moisParam : moisCourant;

  const horizonParam = Number(event.url.searchParams.get("horizon"));
  const horizon = (HORIZONS as readonly number[]).includes(horizonParam)
    ? horizonParam
    : HORIZON_DEFAUT_MOIS;

  const { zones, zoneId } = await resoudreFiltreZone(event.url, tenantId);
  const suffixeZone = zoneId ? `&zone=${encodeURIComponent(zoneId)}` : "";

  const premierJour = `${mois}-01`;
  const dernierMois = decalerMois(mois, horizon - 1);
  const joursDernierMois = joursDuMois(dernierMois);
  const finExclue = ajouterJours(joursDernierMois[joursDernierMois.length - 1]!, 1);

  const debutHistorique = `${decalerMois(moisCourant, -5)}-01`;
  const finHistorique = ajouterJours(aujourdHui, 1);

  const rapportsRepo = new DrizzleRapportsRepository();
  const [logementsBruts, reservationsHorizonBrutes, reservationsHistoriqueBrutes] =
    await Promise.all([
      new DrizzleLogementRepository().listerParTenant(tenantId, zoneId),
      rapportsRepo.listerReservationsPeriode(
        tenantId,
        premierJour,
        finExclue,
        zoneId,
      ),
      rapportsRepo.listerReservationsPeriode(
        tenantId,
        debutHistorique,
        finHistorique,
        zoneId,
      ),
    ]);

  // Prévisions d'un compte restreint : uniquement ses logements. Le périmètre
  // s'applique au parc comme aux séjours déjà connus.
  const perimetre = await perimetreDeSession(session, tenantId);
  const logements = filtrerParPerimetre(perimetre, logementsBruts);
  const idsLogements = new Set(logements.map((logement) => logement.id));
  const reservationsHorizon = reservationsHorizonBrutes.filter((reservation) =>
    idsLogements.has(reservation.logementId),
  );
  const reservationsHistorique = reservationsHistoriqueBrutes.filter(
    (reservation) => idsLogements.has(reservation.logementId),
  );

  const logementsActifs = logements.filter(
    (logement) => logement.statut === "actif",
  );

  const sejoursHistorique = reservationsHistorique.filter((reservation) =>
    statutCompteEnPrevision(reservation.statut),
  );
  const idsSejours = sejoursHistorique
    .map((reservation) => reservation.id)
    .filter((id): id is string => typeof id === "string");

  const upsells = rapportsRepo.listerUpsellsParReservation
    ? await rapportsRepo.listerUpsellsParReservation(tenantId, idsSejours)
    : [];

  const historiqueUpsells = agregerHistoriqueUpsells(
    upsells.map((upsell) => ({
      reservationId: upsell.reservationId,
      montantCentimes: upsell.montantCentimes,
    })),
    sejoursHistorique.length,
  );

  const previsions = calculerPrevisionsRevenus({
    moisDebut: mois,
    horizonMois: horizon,
    nombreLogements: logementsActifs.length,
    aujourdHui,
    reservations: reservationsHorizon.map((reservation) => ({
      logementId: reservation.logementId,
      debut: reservation.debut,
      fin: reservation.fin,
      statut: reservation.statut,
      montantCentimes: reservation.montantCentimes,
    })),
    historiqueUpsells,
  });

  const langue = langueRequete(event);
  const t = traductionsPrevisions(langue);
  const moisLibelle = new Intl.DateTimeFormat(
    langue === "fr" ? "fr-FR" : langue,
    { month: "long", year: "numeric" },
  ).format(new Date(`${mois}-01T12:00:00Z`));

  const lien = (moisCible: string, horizonCible = horizon) =>
    `/hote/previsions?mois=${moisCible}&horizon=${horizonCible}${suffixeZone}`;

  return {
    t,
    langue,
    mois,
    moisLibelle,
    horizon,
    horizons: HORIZONS.map((valeur) => ({
      valeur,
      libelle: t.horizonMois(valeur),
      href: lien(mois, valeur),
    })),
    zones,
    zone: zoneId ?? "",
    suffixeZone,
    precedent: lien(decalerMois(mois, -1)),
    courant: lien(moisCourant),
    suivant: lien(decalerMois(mois, 1)),
    retour: "/hote/rapports",
    kpis: [
      {
        libelle: t.kpiCaReserve,
        valeur: formaterEuros(previsions.caReserveCentimes),
        note: t.sejours(
          reservationsHorizon.filter(
            (reservation) =>
              statutCompteEnPrevision(reservation.statut) &&
              reservation.debut >= premierJour &&
              reservation.debut < finExclue,
          ).length,
        ),
      },
      {
        libelle: t.kpiCaTotal,
        valeur: formaterEuros(previsions.caTotalCentimes),
        note: `+ ${formaterEuros(previsions.caPotentielCentimes)}`,
      },
      {
        libelle: t.kpiUpsells,
        valeur: formaterEuros(previsions.caUpsellsCentimes),
        note: `${Math.round(previsions.upsells.tauxAttache * 100)} %`,
      },
      {
        libelle: t.kpiOccupation,
        valeur: `${Math.round(previsions.tauxOccupation * 100)} %`,
        note: t.nuits(previsions.nuitsReservees),
      },
      {
        libelle: t.kpiAdr,
        valeur: formaterEuros(previsions.adrCentimes),
        note: "",
      },
      {
        libelle: t.kpiRevpar,
        valeur: formaterEuros(previsions.revparCentimes),
        note: "",
      },
      {
        libelle: t.kpiReste,
        valeur: String(previsions.nuitsRestantes),
        note: formaterEuros(previsions.caPotentielCentimes),
      },
    ],
    lignes: previsions.mois.map((ligne) => {
      const [annee, numero] = ligne.mois.split("-");
      return {
        mois: ligne.mois,
        libelle: new Intl.DateTimeFormat(
          langue === "fr" ? "fr-FR" : langue,
          { month: "short", year: "numeric" },
        ).format(new Date(`${annee}-${numero}-15T12:00:00Z`)),
        nuitsDisponibles: ligne.nuitsDisponibles,
        nuitsReservees: ligne.nuitsReservees,
        nuitsRestantes: ligne.nuitsRestantes,
        occupation: `${Math.round(ligne.tauxOccupation * 100)} %`,
        caReserve: formaterEuros(ligne.caReserveCentimes),
        caUpsells: formaterEuros(ligne.caUpsellsCentimes),
        caTotal: formaterEuros(ligne.caTotalCentimes),
        caPotentiel: formaterEuros(ligne.caPotentielCentimes),
      };
    }),
    upsells: {
      tauxAttache: `${Math.round(previsions.upsells.tauxAttache * 100)} %`,
      parSejour: formaterEuros(previsions.upsells.parSejourCentimes),
      historique: `${formaterEuros(previsions.upsells.caHistoriqueCentimes)} · ${t.sejours(previsions.upsells.sejoursHistoriques)}`,
      aucun: previsions.upsells.sejoursHistoriques === 0,
    },
    hypotheses: previsions.hypotheses,
    nombreLogements: logementsActifs.length,
  };
};
