import {
  ajouterJours,
  decalerMois,
  joursDuMois,
  moisCourant,
  moisValide,
} from "@/domain/calendrier";
import { formaterCommissionBp, montantCommission } from "@/domain/commission";
import {
  calculerIndicateurs,
  montantProratise,
  statutCompteDansStatistiques,
} from "@/domain/statistiques";
import {
  agregerProjectionNet,
  indicateursRendement,
} from "@/domain/proprietaire-stats";
import { calculerPrevisionsRevenus } from "@/domain/previsions-revenus";
import { jourParis } from "@/lib/date-paris";
import { DrizzleBlocageRepository } from "@/infrastructure/db/repositories/blocage-repository";
import { DrizzleFactureRepository } from "@/infrastructure/db/repositories/facture-repository";
import { DrizzleLogementProprietaireRepository } from "@/infrastructure/db/repositories/logement-proprietaire-repository";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { DrizzleReservationRepository } from "@/infrastructure/db/repositories/reservation-repository";
import { formaterEuros } from "@/lib/format";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import { lireApercu } from "@/lib/server/apercu";
import type { PageServerLoad } from "./$types";
import { langueRequete } from "@/lib/server/langue";
import { traductionsApiInterne } from "@/lib/i18n-api-interne";
import { traductionsNavigation } from "@/lib/i18n-nav";
import { traductionsProprio } from "@/lib/i18n-proprio";
import { formaterAvecOptions, formaterMois, formaterNombreAvecOptions } from "@/lib/i18n/formater";

export const load: PageServerLoad = async (event) => {
  const langue = langueRequete(event);
  const tNav = traductionsNavigation(langue);
  const t = traductionsProprio(langue);
  const session = requireRole(event, ["proprietaire", "admin", "hote"]);
  const tenantId = tenantIdDeSession(session);
  const demande = event.url.searchParams.get("mois");
  const mois = demande && moisValide(demande) ? demande : moisCourant();
  // Le rôle effectif tient compte de l'aperçu : un admin qui prévisualise
  // « propriétaire » doit voir exactement ce que verrait ce rôle.
  const estProprietaire =
    (lireApercu(event, session)?.role ?? session.user.role) === "proprietaire";

  const logements = estProprietaire
    ? await new DrizzleLogementProprietaireRepository().listerLogements(
        tenantId,
        session.user.id,
      )
    : await new DrizzleLogementRepository().listerParTenant(tenantId);

  if (logements.length === 0) {
    return { tNav,
      t,
      langue,
      vide: true as const,
      mois,
      moisLabel: formaterMois(`${mois}-01`, langue),
      nom: session.user.name,
    };
  }

  const ids = new Set(logements.map((logement) => logement.id));
  const assignations = estProprietaire
    ? (
        await new DrizzleLogementProprietaireRepository().listerAssignations(
          tenantId,
        )
      ).filter((assignation) => assignation.userId === session.user.id)
    : [];
  const commissionParLogement = new Map(
    assignations.map((assignation) => [
      assignation.logementId,
      assignation.commissionBp,
    ]),
  );
  const chargesParLogement = new Map(
    assignations.map((assignation) => [
      assignation.logementId,
      assignation.chargesMensuellesCentimes,
    ]),
  );

  const jours = joursDuMois(mois);
  const premier = jours[0];
  const dernier = jours[jours.length - 1];
  if (!premier || !dernier) {
    throw new Error(traductionsApiInterne(langue).moisInvalidePoint);
  }
  const pourcent = (valeur: number | null): string =>
    valeur === null
      ? "—"
      : formaterNombreAvecOptions(valeur, langue, {
          style: "percent",
          maximumFractionDigits: 0,
        });

  const reservations = (
    await new DrizzleReservationRepository().listerParMois(
      tenantId,
      premier,
      ajouterJours(dernier, 1),
    )
  ).filter((reservation) => ids.has(reservation.logementId));
  const factures = (
    await new DrizzleFactureRepository().listerParMois(
      tenantId,
      premier,
      dernier,
    )
  ).filter((facture) => ids.has(facture.logementId));

  // Le CA de tête suit la même règle que les lignes : statuts comptés et
// prorata des nuits de la période, jamais le montant brut d'un séjour à cheval.
  const ca = reservations
    .filter((reservation) =>
      statutCompteDansStatistiques(reservation.statut),
    )
    .reduce(
      (total, reservation) =>
        total +
        montantProratise(
          reservation.montantCentimes,
          reservation.debut,
          reservation.fin,
          premier,
          ajouterJours(dernier, 1),
        ),
      0,
    );
  const ht = factures.reduce(
    (total, facture) => total + facture.montantHtCentimes,
    0,
  );
  const ttc = factures.reduce(
    (total, facture) => total + facture.montantTtcCentimes,
    0,
  );

  const blocages = (
    await new DrizzleBlocageRepository().listerParMois(
      tenantId,
      premier,
      ajouterJours(dernier, 1),
    )
  ).filter((blocage) => ids.has(blocage.logementId));

  let commissionTotaleCentimes = 0;
  let chargesTotalesCentimes = 0;
  let nuitsVenduesTotal = 0;
  let nuitsDisponiblesTotal = 0;
  let caProratiseTotal = 0;

  const lignes = logements.map((logement) => {
    const resas = reservations.filter(
      (reservation) => reservation.logementId === logement.id,
    );
    const facts = factures.filter((facture) => facture.logementId === logement.id);
    // Le CA d'un séjour à cheval est proratisé : le propriétaire ne voit pas
    // un mois gonflé par un séjour qui appartient en partie au suivant.
    const caLogement = resas
      .filter((reservation) =>
        statutCompteDansStatistiques(reservation.statut),
      )
      .reduce(
        (total, reservation) =>
          total +
          montantProratise(
            reservation.montantCentimes,
            reservation.debut,
            reservation.fin,
            premier,
            ajouterJours(dernier, 1),
          ),
        0,
      );
    const commissionBp = estProprietaire
      ? (commissionParLogement.get(logement.id) ?? 0)
      : null;
    const commission =
      commissionBp === null ? 0 : montantCommission(caLogement, commissionBp);
    const charges =
      commissionBp === null ? 0 : (chargesParLogement.get(logement.id) ?? 0);
    const indicateurs = calculerIndicateurs({
      periode: { debut: premier, fin: ajouterJours(dernier, 1) },
      logementsActifs: 1,
      reservations: resas.map((reservation) => ({
        logementId: reservation.logementId,
        debut: reservation.debut,
        fin: reservation.fin,
        statut: reservation.statut,
        montantCentimes: reservation.montantCentimes,
      })),
      blocages: blocages
        .filter((blocage) => blocage.logementId === logement.id)
        .map((blocage) => ({
          logementId: blocage.logementId,
          debut: blocage.debut,
          fin: blocage.fin,
        })),
    });
    const rendement = indicateursRendement({
      caCentimes: caLogement,
      commissionCentimes: commission,
      chargesCentimes: charges,
      nuitsVendues: indicateurs.nuitsVendues,
      nuitsDisponibles: indicateurs.nuitsDisponibles,
    });
    commissionTotaleCentimes += commission;
    chargesTotalesCentimes += charges;
    nuitsVenduesTotal += indicateurs.nuitsVendues;
    nuitsDisponiblesTotal += indicateurs.nuitsDisponibles;
    caProratiseTotal += caLogement;
    return {
      id: logement.id,
      nom: logement.nom,
      sejours: resas.filter((reservation) =>
        statutCompteDansStatistiques(reservation.statut),
      ).length,
      ca: formaterEuros(caLogement),
      commission: formaterEuros(commission),
      charges: formaterEuros(charges),
      taux: commissionBp === null ? null : formaterCommissionBp(commissionBp),
      net: formaterEuros(rendement.netCentimes),
      rendement:
        rendement.rendementNet === null
          ? "—"
          : formaterNombreAvecOptions(rendement.rendementNet, langue, {
              style: "percent",
              maximumFractionDigits: 1,
            }),
      rendementNet: rendement.rendementNet,
      netParNuit:
        rendement.netParNuitCentimes === null
          ? "—"
          : formaterEuros(rendement.netParNuitCentimes),
      occupation: pourcent(rendement.tauxOccupation),
      vacance: pourcent(rendement.tauxVacance),
      ht: formaterEuros(
        facts.reduce((total, facture) => total + facture.montantHtCentimes, 0),
      ),
      ttc: formaterEuros(
        facts.reduce((total, facture) => total + facture.montantTtcCentimes, 0),
      ),
    };
  });
  const nomsLogements = new Map(
    logements.map((logement) => [logement.id, logement.nom]),
  );
  const sejoursDetail = reservations
    .map((reservation) => ({
      id: reservation.id,
      ref: reservation.ref,
      logement: nomsLogements.get(reservation.logementId) ?? "",
      clientNom: reservation.clientNom,
      debut: reservation.debut,
      fin: reservation.fin,
      montant: formaterEuros(reservation.montantCentimes),
    }))
    .sort((a, b) => a.debut.localeCompare(b.debut));

  // --- Tendance 12 mois du net propriétaire ---
  const debutSerie = `${decalerMois(mois, -11)}-01`;
  const reservationsSerie = (
    await new DrizzleReservationRepository().listerParMois(
      tenantId,
      debutSerie,
      ajouterJours(dernier, 1),
    )
  ).filter((reservation) => ids.has(reservation.logementId));
  const reservationsSerieParLogement = new Map<
    string,
    (typeof reservationsSerie)[number][]
  >();
  for (const reservation of reservationsSerie) {
    const liste =
      reservationsSerieParLogement.get(reservation.logementId) ?? [];
    liste.push(reservation);
    reservationsSerieParLogement.set(reservation.logementId, liste);
  }
  const serie = Array.from({ length: 12 }, (_, index) => {
    const moisSerie = decalerMois(mois, index - 11);
    const joursSerie = joursDuMois(moisSerie);
    const debut = joursSerie[0]!;
    const fin = ajouterJours(joursSerie[joursSerie.length - 1]!, 1);
    let netCentimes = 0;
    for (const logement of logements) {
      const resas =
        reservationsSerieParLogement.get(logement.id) ?? [];
      const ca = resas
        .filter((reservation) => reservation.statut !== "annulee")
        .reduce(
          (total, reservation) =>
            total +
            montantProratise(
              reservation.montantCentimes,
              reservation.debut,
              reservation.fin,
              debut,
              fin,
            ),
          0,
        );
      const commissionBp = estProprietaire
        ? (commissionParLogement.get(logement.id) ?? 0)
        : 0;
      const commission = montantCommission(ca, commissionBp);
      const charges = estProprietaire
        ? (chargesParLogement.get(logement.id) ?? 0)
        : 0;
      netCentimes += ca - commission - charges;
    }
    return {
      cle: moisSerie,
      libelle: formaterAvecOptions(new Date(`${moisSerie}-15T12:00:00Z`), langue, {
        month: "short",
        year: "2-digit",
        timeZone: "UTC",
      }),
      netCentimes,
    };
  });

  // --- Projection du net propriétaire (6 mois) ---
  // Même moteur que les prévisions hôte, appliqué logement par logement :
  // le taux de commission reste celui de chaque mandat.
  const aujourdHui = jourParis();
  const debutProjection = `${moisCourant()}-01`;
  const finProjection = `${decalerMois(moisCourant(), 6)}-01`;
  const reservationsProjection = (
    await new DrizzleReservationRepository().listerParMois(
      tenantId,
      debutProjection,
      finProjection,
    )
  ).filter((reservation) => ids.has(reservation.logementId));
  const blocagesProjection = (
    await new DrizzleBlocageRepository().listerParMois(
      tenantId,
      debutProjection,
      finProjection,
    )
  ).filter((blocage) => ids.has(blocage.logementId));
  const projectionParLogement = logements.map((logement) => {
    const commissionBp = estProprietaire
      ? (commissionParLogement.get(logement.id) ?? 0)
      : 0;
    const previsions = calculerPrevisionsRevenus({
      moisDebut: moisCourant(),
      horizonMois: 6,
      nombreLogements: 1,
      reservations: reservationsProjection
        .filter((reservation) => reservation.logementId === logement.id)
        .map((reservation) => ({
          logementId: reservation.logementId,
          debut: reservation.debut,
          fin: reservation.fin,
          statut: reservation.statut,
          montantCentimes: reservation.montantCentimes,
        })),
      blocages: blocagesProjection
        .filter((blocage) => blocage.logementId === logement.id)
        .map((blocage) => ({
          logementId: blocage.logementId,
          debut: blocage.debut,
          fin: blocage.fin,
        })),
      aujourdHui,
    });
    return {
      commissionBp,
      chargesMensuellesCentimes: estProprietaire
        ? (chargesParLogement.get(logement.id) ?? 0)
        : 0,
      mois: previsions.mois.map((point) => ({
        mois: point.mois,
        caTotalCentimes: point.caTotalCentimes,
      })),
    };
  });
  const projection = agregerProjectionNet(
    projectionParLogement,
    montantCommission,
  ).map((point) => ({
    ...point,
    libelle: formaterAvecOptions(new Date(`${point.mois}-15T12:00:00Z`), langue, {
      month: "short",
      year: "2-digit",
      timeZone: "UTC",
    }),
    ca: formaterEuros(point.caTotalCentimes),
    commission: formaterEuros(point.commissionCentimes),
    charges: formaterEuros(point.chargesCentimes),
    net: formaterEuros(point.netCentimes),
    netCentimes: point.netCentimes,
    netNegatif: point.netCentimes < 0,
  }));
  const totalRendement = indicateursRendement({
    caCentimes: caProratiseTotal,
    commissionCentimes: commissionTotaleCentimes,
    chargesCentimes: chargesTotalesCentimes,
    nuitsVendues: nuitsVenduesTotal,
    nuitsDisponibles: nuitsDisponiblesTotal,
  });

  return { tNav,
    t,
    langue,
    vide: false as const,
    mois,
    moisLabel: formaterMois(`${mois}-01`, langue),
    moisPrecedent: decalerMois(mois, -1),
    moisSuivant: decalerMois(mois, 1),
    moisCourant: moisCourant(),
    nom: session.user.name,
    estProprietaire,
    logements: lignes,
    sejoursDetail,
    serie,
    sejours: reservations.filter((reservation) =>
      statutCompteDansStatistiques(reservation.statut),
    ).length,
    factures: factures.length,
    ca: formaterEuros(ca),
    ht: formaterEuros(ht),
    ttc: formaterEuros(ttc),
    commissionTotale: formaterEuros(commissionTotaleCentimes),
    chargesTotales: formaterEuros(chargesTotalesCentimes),
    netTotal: formaterEuros(totalRendement.netCentimes),
    occupation: pourcent(totalRendement.tauxOccupation),
    vacance: pourcent(totalRendement.tauxVacance),
    rendement:
      totalRendement.rendementNet === null
        ? "—"
        : formaterNombreAvecOptions(totalRendement.rendementNet, langue, {
            style: "percent",
            maximumFractionDigits: 1,
          }),
    netParNuit:
      totalRendement.netParNuitCentimes === null
        ? "—"
        : formaterEuros(totalRendement.netParNuitCentimes),
    projection,
  };
};
