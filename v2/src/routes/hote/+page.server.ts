import { ajouterJours, joursDuMois } from "@/domain/calendrier";
import { filtrerParLogement, filtrerParPerimetre } from "@/domain/perimetre";
import { DrizzleEcheancesPaiementRepository } from "@/infrastructure/db/repositories/echeances-paiement-repository";
import { DrizzleFactureRepository } from "@/infrastructure/db/repositories/facture-repository";
import { DrizzleFilsVoyageurRepository } from "@/infrastructure/db/repositories/fils-voyageur-repository";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { DrizzleReservationRepository } from "@/infrastructure/db/repositories/reservation-repository";
import { DrizzleTicketRepository } from "@/infrastructure/db/repositories/ticket-repository";
import { jourParis } from "@/lib/date-paris";
import { formaterEuros } from "@/lib/i18n/formater";
import { formaterMessage as tf } from "@/lib/i18n/message";
import { traductionsTableauBord } from "@/lib/i18n-dashboard";
import { nomModuleStaff } from "@/lib/i18n-staff";
import { lireApercu } from "@/lib/server/apercu";
import { mesurerParcours } from "@/lib/server/mesure-ergonomie";
import { perimetreDeSession } from "@/lib/server/perimetre";
import {
  estSuperAdmin,
  requireRole,
  tenantIdDeSession,
} from "@/lib/server/session";
import type { PageServerLoad } from "./$types";
import { langueRequete } from "@/lib/server/langue";
import { traductionsNavigation } from "@/lib/i18n-nav";

/**
 * Tableau de bord hôte (T062/T063) : bloc « À faire maintenant » construit à
 * partir des données réellement disponibles, sans inventer de compteur.
 *
 * Priorités : 0 impayés, 1 urgences (incidents), 2 messages non lus,
 * 3 retards (départs non confirmés), 4 jour même (arrivées, départs).
 */
export type PrioriteAction = 0 | 1 | 2 | 3 | 4;

export type BadgeAction = "impayes" | "urgences" | "messages" | "retards";

export interface ActionTableauBord {
  id: string;
  priorite: PrioriteAction;
  libelle: string;
  raison: string;
  href: string;
  badge?: BadgeAction;
  compteur?: number;
}

export interface BadgesTableauBord {
  impayes: number;
  urgences: number;
  messages: number;
  retards: number;
}

export interface ResultatRechercheTableauBord {
  id: string;
  titre: string;
  detail: string;
  href: string;
}

/** Filtres du bloc « À faire maintenant », pilotés par l'URL (sans JS). */
export type FiltreTableauBord = "tout" | "urgent" | "jour";

const FILTRES: readonly FiltreTableauBord[] = ["tout", "urgent", "jour"];

const estFiltre = (valeur: string): valeur is FiltreTableauBord =>
  (FILTRES as readonly string[]).includes(valeur);

const LIMITE_ACTIONS = 5;
/** Fils dont on inspecte les messages pour compter les non lus. */
const LIMITE_FILS_ANALYSES = 12;

export const load: PageServerLoad = async (event) => {
  const langue = langueRequete(event);

  const t = traductionsTableauBord(langue);
  const tNav = traductionsNavigation(langue);
  const session = requireRole(event, ["admin", "hote", "comptable"]);
  const apercu = lireApercu(event, session);
  const tenantId = tenantIdDeSession(session);
  const roleEffectif = apercu?.role ?? session.user.role ?? "";
  // SC-011 : le hook renvoie ici avec le module fermé, pour que la page dise
  // pourquoi elle s'est rabattue sur le tableau de bord — jamais un retour muet.
  const moduleFerme = event.url.searchParams.get("moduleFerme")?.trim() || null;
  const moduleFermeNom = nomModuleStaff(langue, moduleFerme);

  const perimetre = await perimetreDeSession(session, tenantId);
  const logements = filtrerParPerimetre(
    perimetre,
    await new DrizzleLogementRepository().listerParTenant(tenantId),
  );
  const aujourdHui = jourParis();
  const mois = aujourdHui.slice(0, 7);
  const jours = joursDuMois(mois);
  const premier = jours[0];
  const dernier = jours[jours.length - 1];
  if (!premier || !dernier) throw new Error(t.erreurMoisCourant);

  const reservations = filtrerParLogement(
    perimetre,
    await new DrizzleReservationRepository().listerParMois(
      tenantId,
      premier,
      ajouterJours(dernier, 1),
    ),
  );

  const caMois = reservations
    .filter((reservation) => reservation.statut !== "annulee")
    .reduce((total, reservation) => total + reservation.montantCentimes, 0);
  const dans7Jours = ajouterJours(aujourdHui, 7);
  const nomLogement = (id: string) =>
    logements.find((logement) => logement.id === id)?.nom ?? id;

  /* --- Sources d'action : disponibles côté serveur, aucun chiffre inventé --- */

  const idsLogements = new Set(logements.map((logement) => logement.id));
  const [facturesEnRetardBrutes, echeancesEnRetardBrutes] = await Promise.all([
    new DrizzleFactureRepository().listerAEcheance(tenantId, aujourdHui),
    new DrizzleEcheancesPaiementRepository().listerEnRetard(tenantId, aujourdHui),
  ]);
  // Compteurs du tableau de bord : eux aussi bornés au périmètre. Un hôte
  // restreint ne doit pas lire « 12 impayés » pour un parc qu'il ne voit pas.
  const facturesEnRetard = filtrerParLogement(
    perimetre,
    facturesEnRetardBrutes,
  );
  // Une échéance ne porte pas le logement : on relit ses réservations, y
  // compris hors du mois affiché.
  const reservationsEcheances = perimetre.toutLeTenant
    ? []
    : await new DrizzleReservationRepository().listerParIds(
        tenantId,
        echeancesEnRetardBrutes.map((echeance) => echeance.reservationId),
      );
  const logementParReservation = new Map(
    reservationsEcheances.map((reservation) => [
      reservation.id,
      reservation.logementId,
    ]),
  );
  const echeancesEnRetard = perimetre.toutLeTenant
    ? echeancesEnRetardBrutes
    : echeancesEnRetardBrutes.filter((echeance) => {
        const logementId = logementParReservation.get(echeance.reservationId);
        return logementId !== undefined && idsLogements.has(logementId);
      });

  const incidents = (await new DrizzleTicketRepository().lister(tenantId))
    .filter(
      (ticket) => ticket.statut === "ouvert" || ticket.statut === "en_cours",
    )
    .filter(
      (ticket) =>
        perimetre.toutLeTenant ||
        (ticket.logementId !== null && idsLogements.has(ticket.logementId)),
    );
  const incidentsUrgents = incidents.filter(
    (ticket) => ticket.priorite === "urgente" || ticket.priorite === "haute",
  );

  const depotFils = new DrizzleFilsVoyageurRepository();
  const filsOuverts = (
    await depotFils.listerParTenant(tenantId, { statut: "ouvert" })
  )
    .filter(
      (fil) =>
        perimetre.toutLeTenant ||
        (fil.logementId !== null && idsLogements.has(fil.logementId)),
    )
    .slice(0, LIMITE_FILS_ANALYSES);
  // FR-027 : résumé agrégé en une requête au lieu d'un `listerMessages` par fil.
  const resumesFils = await depotFils.resumerMessagesParFils(
    tenantId,
    filsOuverts.map((fil) => fil.id),
  );
  const filsNonLus = filsOuverts
    .map((fil) => ({ fil, nonLus: resumesFils.get(fil.id)?.nonLus ?? 0 }))
    .filter((entree) => entree.nonLus > 0);

  const arriveesDuJour = reservations.filter(
    (reservation) =>
      reservation.statut !== "annulee" && reservation.debut === aujourdHui,
  );
  const departsDuJour = reservations.filter(
    (reservation) =>
      reservation.statut !== "annulee" && reservation.fin === aujourdHui,
  );
  /* Seuls les séjours réellement engagés comptent comme retard : un
     brouillon ou une réservation annulée n'a pas de check-out à confirmer. */
  const statutEngage = (statut: string) =>
    statut === "confirmee" || statut === "en_sejour" || statut === "terminee";
  const departsNonConfirmes = reservations.filter(
    (reservation) =>
      statutEngage(reservation.statut) &&
      reservation.departConfirmeLe === null &&
      reservation.fin >= aujourdHui &&
      reservation.fin <= dans7Jours,
  );

  /* --- Bloc « À faire maintenant » --- */

  const actions: ActionTableauBord[] = [];

  if (facturesEnRetard.length > 0) {
    actions.push({
      id: "impayes",
      priorite: 0,
      libelle: tf(t.actionImpayesLibelle, { n: facturesEnRetard.length }, langue),
      raison: tf(
        t.actionImpayesRaison,
        {
          date: facturesEnRetard[0]?.echeance ?? aujourdHui,
          montant: formaterEuros(
            facturesEnRetard.reduce(
              (total, facture) => total + facture.montantTtcCentimes,
              0,
            ),
            langue,
          ),
        },
        langue,
      ),
      href: "/hote/factures",
      badge: "impayes",
      compteur: facturesEnRetard.length,
    });
  }

  if (incidentsUrgents.length > 0) {
    actions.push({
      id: "urgences",
      priorite: 1,
      libelle: tf(t.actionUrgencesLibelle, { n: incidentsUrgents.length }, langue),
      raison: tf(
        t.actionUrgencesRaison,
        {
          n: incidentsUrgents.filter((ticket) => ticket.priorite === "urgente")
            .length,
        },
        langue,
      ),
      /* Les tickets sont listés par la page /support (requireSession). */
      href: "/support",
      badge: "urgences",
      compteur: incidentsUrgents.length,
    });
  }

  if (filsNonLus.length > 0) {
    const totalNonLus = filsNonLus.reduce(
      (total, entree) => total + entree.nonLus,
      0,
    );
    const premierFil = filsNonLus[0];
    actions.push({
      id: "messages",
      priorite: 2,
      libelle: tf(t.actionMessagesLibelle, { n: totalNonLus }, langue),
      raison: tf(
        t.actionMessagesRaison,
        {
          n: filsNonLus.length,
          nom: premierFil?.fil.voyageurNom ?? "",
        },
        langue,
      ),
      href: premierFil
        ? `/hote/messages/fils/${premierFil.fil.id}`
        : "/hote/messages",
      badge: "messages",
      compteur: totalNonLus,
    });
  }

  if (departsNonConfirmes.length > 0) {
    actions.push({
      id: "retards",
      priorite: 3,
      libelle: tf(t.actionRetardsLibelle, { n: departsNonConfirmes.length }, langue),
      raison: tf(
        t.actionRetardsRaison,
        {
          date: departsNonConfirmes[0]?.fin ?? aujourdHui,
          logement: nomLogement(departsNonConfirmes[0]?.logementId ?? ""),
        },
        langue,
      ),
      href: "/hote/planning",
      badge: "retards",
      compteur: departsNonConfirmes.length,
    });
  }

  if (arriveesDuJour.length > 0) {
    actions.push({
      id: "arrivees",
      priorite: 4,
      libelle: tf(t.actionArriveesLibelle, { n: arriveesDuJour.length }, langue),
      raison: tf(
        t.actionArriveesRaison,
        {
          logements: arriveesDuJour
            .map((reservation) => nomLogement(reservation.logementId))
            .slice(0, 2)
            .join(", "),
        },
        langue,
      ),
      href: "#arrivees-du-jour",
    });
  }

  if (departsDuJour.length > 0) {
    actions.push({
      id: "departs",
      priorite: 4,
      libelle: tf(t.actionDepartsLibelle, { n: departsDuJour.length }, langue),
      raison: tf(
        t.actionDepartsRaison,
        {
          confirmes: departsDuJour.filter(
            (reservation) => reservation.departConfirmeLe,
          ).length,
          total: departsDuJour.length,
        },
        langue,
      ),
      href: "#departs-du-jour",
    });
  }

  const badges: BadgesTableauBord = {
    impayes: facturesEnRetard.length + echeancesEnRetard.length,
    urgences: incidentsUrgents.length,
    messages: filsNonLus.reduce((total, entree) => total + entree.nonLus, 0),
    retards: departsNonConfirmes.length,
  };

  /* --- Filtres et recherche (formulaires natifs) --- */

  const filtreParam = event.url.searchParams.get("filtre") ?? "tout";
  const filtre: FiltreTableauBord = estFiltre(filtreParam) ? filtreParam : "tout";
  const recherche = (event.url.searchParams.get("recherche") ?? "").trim();

  const erreurs: { recherche?: string } = {};
  if (recherche.length === 1) {
    erreurs.recherche = t.rechercheErreurCourte;
  } else if (recherche.length > 64) {
    erreurs.recherche = t.rechercheErreurLongue;
  }

  const rechercheActive = recherche.length >= 2 && !erreurs.recherche;
  /* La recherche porte sur tous les séjours du tenant, pas seulement le mois
     affiché. FR-026 : filtre et limite sont appliqués en SQL (8 résultats),
     jamais un chargement complet suivi d'un filtre en mémoire. */
  const reservationsRecherche = rechercheActive
    ? await new DrizzleReservationRepository().rechercher(tenantId, recherche, 8)
    : [];
  const resultats: ResultatRechercheTableauBord[] = reservationsRecherche.map(
    (reservation) => ({
      id: reservation.id,
      titre: reservation.clientNom ?? reservation.ref,
      detail: `${nomLogement(reservation.logementId)} · ${reservation.debut} → ${reservation.fin} · ${reservation.ref}`,
      href: `/hote/planning?mois=${reservation.debut.slice(0, 7)}`,
    }),
  );

  const actionsFiltrees = (() => {
    const parPriorite = [...actions].sort(
      (a, b) => a.priorite - b.priorite || a.libelle.localeCompare(b.libelle),
    );
    if (filtre === "urgent") {
      return parPriorite.filter((action) => action.priorite <= 3);
    }
    if (filtre === "jour") {
      return parPriorite.filter((action) => action.id === "arrivees" || action.id === "departs");
    }
    return parPriorite;
  })();

  /* --- Mesure (T091) : ouverture du parcours hôte « 5 minutes » --- */
  // Événement anonyme, fermé, sans texte libre ; jamais bloquant pour l'affichage.
  await mesurerParcours(event, tenantId, {
    nom: "etape_vue",
    parcoursId: "P-HOTE-5",
    surface: "staff",
    route: "/hote",
    etape: "ouverture",
    role: roleEffectif,
  });

  return { tNav,
    t,
    langue,
    nom: session.user.name,
    email: session.user.email,
    roleEffectif,
    tenantId,
    moduleFerme,
    moduleFermeNom,
    apercu: Boolean(apercu),
    superAdmin: estSuperAdmin(session) && !apercu,
    aujourdHui,
    stats: {
      logements: logements.filter((logement) => logement.statut !== "archive").length,
      reservations: reservations.length,
      caMois: formaterEuros(caMois, langue),
    },
    arrivees: reservations
      .filter(
        (reservation) =>
          reservation.debut >= aujourdHui && reservation.debut <= dans7Jours,
      )
      .sort((a, b) => a.debut.localeCompare(b.debut))
      .map((reservation) => ({
        id: reservation.id,
        date: reservation.debut,
        logement: nomLogement(reservation.logementId),
        montant: formaterEuros(reservation.montantCentimes, langue),
      })),
    departs: reservations
      .filter(
        (reservation) =>
          reservation.fin >= aujourdHui && reservation.fin <= dans7Jours,
      )
      .sort((a, b) => a.fin.localeCompare(b.fin))
      .map((reservation) => ({
        id: reservation.id,
        date: reservation.fin,
        logement: nomLogement(reservation.logementId),
        montant: formaterEuros(reservation.montantCentimes, langue),
        confirme: Boolean(reservation.departConfirmeLe),
      })),
    /* Bloc « À faire maintenant » (T062) et badges (T063). */
    actions: actionsFiltrees.slice(0, LIMITE_ACTIONS),
    totalActions: actions.length,
    badges,
    filtre,
    recherche,
    erreurs,
    resultats,
    arriveesDuJour: arriveesDuJour.map((reservation) => ({
      id: reservation.id,
      logement: nomLogement(reservation.logementId),
      ref: reservation.ref,
      voyageur: reservation.clientNom ?? reservation.clientEmail ?? "",
      montant: formaterEuros(reservation.montantCentimes, langue),
      source: reservation.source,
    })),
    departsDuJour: departsDuJour.map((reservation) => ({
      id: reservation.id,
      logement: nomLogement(reservation.logementId),
      ref: reservation.ref,
      voyageur: reservation.clientNom ?? reservation.clientEmail ?? "",
      montant: formaterEuros(reservation.montantCentimes, langue),
      confirme: Boolean(reservation.departConfirmeLe),
    })),
  };
};
