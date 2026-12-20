import { fail, isRedirect, redirect } from "@sveltejs/kit";
import { CreerFacture } from "@/application/use-cases/creer-facture";
import { ObtenirParametresFiscaux } from "@/application/use-cases/parametres-fiscaux";
import { RelancerFacturesEchues } from "@/application/use-cases/relancer-factures-echues";
import {
  ajouterJours,
  decalerMois,
  joursDuMois,
  moisCourant,
  moisValide,
} from "@/domain/calendrier";
import { ErreurMetier } from "@/domain/erreurs";
import { prochainNumeroFacture } from "@/domain/facture";
import { montantTaxeSejour, montantTva } from "@/domain/fiscal";
import {
  exigerGestionLogement,
  exigerPorteeTenant,
  filtrerParPerimetre,
} from "@/domain/perimetre";
import { nuitsSejour } from "@/domain/planning";
import type { Reservation } from "@/domain/reservation";
import { creerEmailSmtp } from "@/infrastructure/adapters/email-smtp";
import { withTenant } from "@/infrastructure/db/client";
import { DrizzleFactureRepository } from "@/infrastructure/db/repositories/facture-repository";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { DrizzlePaiementRepository } from "@/infrastructure/db/repositories/paiement-repository";
import { DrizzleParametresFiscauxRepository } from "@/infrastructure/db/repositories/parametres-fiscaux-repository";
import { DrizzleRelanceFactureRepository } from "@/infrastructure/db/repositories/relance-facture-repository";
import { DrizzleReservationRepository } from "@/infrastructure/db/repositories/reservation-repository";
import { DrizzleTenantRepository } from "@/infrastructure/db/repositories/tenant-repository";
import { auditLogs } from "@/infrastructure/db/schema";
import { jourParis } from "@/lib/date-paris";
import { env } from "@/lib/env";
import { centimesDepuisSaisie, formaterEuros } from "@/lib/format";
import { traductionsFactures } from "@/lib/i18n-factures";
import { formaterMessage as tf } from "@/lib/i18n/message";
import { logErreur } from "@/lib/logger";
import { perimetreDeSession } from "@/lib/server/perimetre";
import {
  requireRole,
  tenantIdDeSession,
} from "@/lib/server/session";
import type { Actions, PageServerLoad } from "./$types";
import { langueRequete } from "@/lib/server/langue";
import { traductionsStatuts } from "@/lib/i18n-statuts";
import { formaterAvecOptions } from "@/lib/i18n/formater";

function texte(donnees: FormData, nom: string): string {
  return String(donnees.get(nom) ?? "").trim();
}

export const load: PageServerLoad = async (event) => {
  const langue = langueRequete(event);

  const statuts = traductionsStatuts(langue);
  const session = requireRole(event, ["admin", "hote", "comptable"]);
  const tenantId = tenantIdDeSession(session);
  const demandé = event.url.searchParams.get("mois");
  const mois = demandé && moisValide(demandé) ? demandé : moisCourant();

  const perimetre = await perimetreDeSession(session, tenantId);
  const logements = filtrerParPerimetre(
    perimetre,
    await new DrizzleLogementRepository().listerParTenant(tenantId),
  );
  const jours = joursDuMois(mois);
  const premier = jours[0]!;
  const dernier = jours[jours.length - 1]!;
  const finMois = ajouterJours(dernier, 1);

  const [reservations, factures, fiscal, échues, relancées] = await Promise.all([
    new DrizzleReservationRepository().listerParMois(
      tenantId,
      premier,
      finMois,
    ),
    new DrizzleFactureRepository().listerParMois(tenantId, premier, dernier),
    new ObtenirParametresFiscaux(
      new DrizzleParametresFiscauxRepository(),
    ).executer(tenantId),
    new DrizzleFactureRepository().listerAEcheance(tenantId, jourParis()),
    new DrizzleRelanceFactureRepository().listerFactureIds(
      tenantId,
      jourParis(),
    ),
  ]);

  const relancees = new Set(relancées);
  const idsLogements = new Set(logements.map((logement) => logement.id));
  const reservationsVisibles = reservations.filter((reservation) =>
    idsLogements.has(reservation.logementId),
  );
  const facturesVisibles = factures.filter((facture) =>
    idsLogements.has(facture.logementId),
  );
  const echeancesVisibles = échues.filter((facture) =>
    idsLogements.has(facture.logementId),
  );
  const aujourdHui = jourParis();
  const dateDefaut =
    mois === aujourdHui.slice(0, 7) ? aujourdHui : premier;
  const annee = Number(mois.slice(0, 4));
  const t = traductionsFactures(langue);
  const moisLabel = formaterAvecOptions(new Date(`${mois}-01T12:00:00Z`), langue, { month: "long", year: "numeric" });

  return { statuts,
    t,
    mois,
    moisLabel,
    moisPrecedent: decalerMois(mois, -1),
    moisSuivant: decalerMois(mois, 1),
    moisCourant: moisCourant(),
    logements: logements.map((logement) => ({
      id: logement.id,
      nom: logement.nom,
      code: logement.code,
    })),
    reservations: reservationsVisibles.map((reservation) => ({
      id: reservation.id,
      ref: reservation.ref,
      logementId: reservation.logementId,
      clientNom: reservation.clientNom,
      debut: reservation.debut,
      fin: reservation.fin,
    })),
    factures: facturesVisibles.map((facture) => ({
      id: facture.id,
      numero: facture.numero,
      clientNom: facture.clientNom,
      dateEmission: facture.dateEmission,
      statut: facture.statut,
      montant: formaterEuros(facture.montantTtcCentimes),
    })),
    totalMois: formaterEuros(
      facturesVisibles.reduce(
        (total, facture) => total + facture.montantTtcCentimes,
        0,
      ),
    ),
    numeroDefaut: prochainNumeroFacture(
      factures.map((facture) => facture.numero),
      annee,
      fiscal.prefixeFacture,
    ),
    dateDefaut,
    tauxTva: (fiscal.tauxTvaBp / 100).toFixed(2).replace(".", ","),
    aRelancer: echeancesVisibles.filter(
      (facture) =>
        !relancees.has(facture.id) && Boolean(facture.clientEmail?.trim()),
    ).length,
    relance: event.url.searchParams.get("relance"),
    relanceKo: event.url.searchParams.get("relanceKo") === "1",
  };
};

export const actions = {
  creer: async (event) => {
    const session = requireRole(event, ["admin", "hote", "comptable"]);
    const tenantId = tenantIdDeSession(session);
    const langue = langueRequete(event);
    const t = traductionsFactures(langue);

    const donnees = await event.request.formData();
    const logementIdSaisi = texte(donnees, "logementId");
    const reservationId = texte(donnees, "reservationId") || null;
    let numero = texte(donnees, "numero");
    const dateEmission = texte(donnees, "dateEmission");
    const clientNomSaisi = texte(donnees, "clientNom");
    const designationSaisie = texte(donnees, "designation");
    const quantiteSaisie = texte(donnees, "quantite");
    const prixEuroSaisi = texte(donnees, "prixUnitaireEuros");

    const tvaSaisie = texte(donnees, "tvaEuros");
    const taxeSaisie = texte(donnees, "taxeEuros");
    const tvaManuelle = tvaSaisie ? centimesDepuisSaisie(tvaSaisie) : null;
    if (tvaSaisie && tvaManuelle === null) {
      return fail(400, { message: t.erreurTva });
    }
    const taxeManuelle = taxeSaisie ? centimesDepuisSaisie(taxeSaisie) : null;
    if (taxeSaisie && taxeManuelle === null) {
      return fail(400, { message: t.erreurTaxeSejour });
    }

    try {
      let reservation: Reservation | null = null;
      if (reservationId) {
        reservation = await new DrizzleReservationRepository().trouverParId(
          tenantId,
          reservationId,
        );
        if (!reservation) {
          return fail(400, {
            message: t.erreurReservation,
          });
        }
      }

      const logementId = reservation ? reservation.logementId : logementIdSaisi;
      // Émettre une facture est une écriture : le logement doit être dans le
      // périmètre au niveau `gestion`.
      exigerGestionLogement(
        await perimetreDeSession(session, tenantId),
        logementId,
      );
      const logement = await new DrizzleLogementRepository().trouverParId(
        tenantId,
        logementId,
      );
      if (!logement) {
        return fail(400, { message: t.erreurLogement });
      }

      const nuits = reservation
        ? nuitsSejour(reservation.debut, reservation.fin)
        : 0;
      const clientNom = clientNomSaisi || reservation?.clientNom || "";
      if (!clientNom) {
        return fail(400, { message: t.erreurClient });
      }
      const designation =
        designationSaisie ||
        (reservation
          ? tf(
              t.designationSejourDates,
              { debut: reservation.debut, fin: reservation.fin },
              langue,
            )
          : t.designationSejour);
      const quantite = quantiteSaisie
        ? Number(quantiteSaisie)
        : reservation
          ? Math.max(1, nuits)
          : 1;
      if (!Number.isInteger(quantite) || quantite <= 0) {
        return fail(400, { message: t.erreurQuantite });
      }
      let prixUnitaireCentimes =
        prixEuroSaisi !== "" ? centimesDepuisSaisie(prixEuroSaisi) : null;
      if (prixUnitaireCentimes === null && reservation) {
        prixUnitaireCentimes = Math.round(
          reservation.montantCentimes / Math.max(1, nuits),
        );
      }
      if (prixUnitaireCentimes === null) {
        return fail(400, { message: t.erreurMontants });
      }

      const parametres = await new ObtenirParametresFiscaux(
        new DrizzleParametresFiscauxRepository(),
      ).executer(tenantId);
      const depotFactures = new DrizzleFactureRepository();
      if (!numero) {
        const annee =
          Number(dateEmission.slice(0, 4)) || new Date().getFullYear();
        const existantes = await depotFactures.listerParMois(
          tenantId,
          `${annee}-01-01`,
          `${annee}-12-31`,
        );
        numero = prochainNumeroFacture(
          existantes.map((facture) => facture.numero),
          annee,
          parametres.prefixeFacture,
        );
      }
      const htCentimes = quantite * prixUnitaireCentimes;
      const tvaCentimes =
        tvaManuelle ?? montantTva(htCentimes, parametres.tauxTvaBp);
      const taxeAuto = reservation
        ? montantTaxeSejour({
            nuits: nuitsSejour(reservation.debut, reservation.fin),
            voyageurs: reservation.voyageurs,
            taxeSejourNuitPersonneCentimes:
              parametres.taxeSejourNuitPersonneCentimes,
            taxeSejourPlafondCentimes: parametres.taxeSejourPlafondCentimes,
          })
        : 0;
      const taxeSejourCentimes = taxeManuelle ?? taxeAuto;

      const facture = await new CreerFacture(depotFactures).executer({
        tenantId,
        logementId,
        reservationId,
        numero,
        clientNom,
        clientEmail: texte(donnees, "clientEmail"),
        langue: reservation?.langue ?? langue,
        dateEmission,
        echeance: texte(donnees, "echeance") || null,
        tvaCentimes,
        taxeSejourCentimes,
        notes: texte(donnees, "notes"),
        lignes: [
          {
            designation,
            quantite,
            prixUnitaireCentimes,
          },
        ],
      });

      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "facture.creer",
          cible: facture.id,
          ref: facture.numero,
          payload: {
            montantHtCentimes: facture.montantHtCentimes,
            tvaCentimes: facture.tvaCentimes,
            taxeSejourCentimes: facture.taxeSejourCentimes,
            montantTtcCentimes: facture.montantTtcCentimes,
            tvaAuto: !tvaSaisie,
            taxeAuto: !taxeSaisie,
          },
        }),
      );

      redirect(303, `/hote/factures/${facture.id}`);
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (error instanceof ErreurMetier) {
        return fail(400, { message: error.message });
      }
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "23505"
      ) {
        return fail(400, { message: t.erreurNumeroExistant });
      }
      logErreur("factures.creer", error, { tenantId, numero });
      return fail(500, { message: t.erreurInattendue });
    }
  },

  relancer: async (event) => {
    const session = requireRole(event, ["admin", "hote", "comptable"]);
    const tenantId = tenantIdDeSession(session);
    const langue = langueRequete(event);
    const t = traductionsFactures(langue);
    const donnees = await event.request.formData();
    const mois = texte(donnees, "mois") || moisCourant();
    const jour = jourParis();

    const retour = (message: string, ko = false): never =>
      redirect(
        303,
        `/hote/factures?mois=${encodeURIComponent(mois)}&relance=${encodeURIComponent(message)}${ko ? "&relanceKo=1" : ""}`,
      );

    try {
      // Les relances partent par e-mail au nom de l'espace : un compte
      // restreint ne relance pas des factures qu'il ne voit pas.
      exigerPorteeTenant(
        await perimetreDeSession(session, tenantId),
        t.relanceReservee,
      );
      const resultat = await new RelancerFacturesEchues(
        new DrizzleFactureRepository(),
        new DrizzlePaiementRepository(),
        new DrizzleRelanceFactureRepository(),
        new DrizzleTenantRepository(),
        creerEmailSmtp(),
      ).executer({ tenantId, jour, baseUrl: env.APP_URL });

      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "facture.relances",
          cible: jour,
          ref: String(resultat.envoyees),
          payload: { ...resultat },
        }),
      );

      const parties: string[] = [];
      if (resultat.envoyees > 0) {
        parties.push(tf(t.relancesEnvoyees, { n: resultat.envoyees }, langue));
      }
      if (resultat.dejaRelancees > 0) {
        parties.push(tf(t.relancesDeja, { n: resultat.dejaRelancees }, langue));
      }
      if (resultat.sansEmail > 0) {
        parties.push(tf(t.relancesSansEmail, { n: resultat.sansEmail }, langue));
      }
      if (resultat.echecs > 0) {
        parties.push(tf(t.relancesEchecs, { n: resultat.echecs }, langue));
      }

      retour(
        parties.length > 0
          ? tf(t.relancesResume, { details: parties.join(" · ") }, langue)
          : t.relancesAucune,
        resultat.echecs > 0,
      );
    } catch (error) {
      if (isRedirect(error)) throw error;
      logErreur("factures.relancer", error, { tenantId, jour });
      retour(t.relancesEchecConfig, true);
    }
  },
} satisfies Actions;
