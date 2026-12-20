/**
 * /voyageur/ha — contrôle du logement pendant le séjour (spec 008, T031/T033).
 *
 * L'accès est identifié par le JETON signé, pas par une session : la route
 * `?t=` est le seul identifiant. Le profil est toujours `voyageur`, jamais lu
 * dans l'URL.
 *
 * Deux niveaux, et c'est la règle centrale :
 *
 *   - la LECTURE reste possible hors séjour (guide, états, récapitulatif) ;
 *   - l'ACTION est refusée hors fenêtre, avec un message explicite.
 *
 * La fenêtre est recalculée à chaque requête depuis la réservation : le jeton
 * ne la porte pas, et ne change jamais.
 */

import { isRedirect } from "@sveltejs/kit";
import { actionAutorisee, fenetreSejour } from "@/domain/ha/fenetre";
import { cacheEtatsHa } from "@/domain/ha/cache-etats";
import { etatAffichable } from "@/domain/ha/fraicheur";
import {
  etatsFraisPourLogement,
  fusionnerEtatsFrais,
} from "@/lib/server/etats-ha-affichage";
import { DrizzleDroitsHaRepository } from "@/infrastructure/db/repositories/droits-ha-repository";
import { DrizzleEtatsHaRepository } from "@/infrastructure/db/repositories/etats-ha-repository";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { DrizzleReservationRepository } from "@/infrastructure/db/repositories/reservation-repository";
import { clotureDeSejour } from "@/lib/server/cloture-sejour";
import { logErreur } from "@/lib/logger";
import { formaterAge, traductionsHa } from "@/lib/i18n-ha";
import { langueRequetePublique } from "@/lib/server/langue";
import { commanderDepuisLcd } from "@/lib/server/service-commande-ha";
import { resoudreBoxDuLogement } from "@/lib/server/sites-config";
import { verifierTokenVoyageur } from "@/lib/voyageur-token";
import type { Actions, PageServerLoad } from "./$types";

function texte(donnees: FormData, nom: string): string {
  return String(donnees.get(nom) ?? "").trim();
}

export const load: PageServerLoad = async (event) => {
  const langue = langueRequetePublique(event);
  const d = traductionsHa(langue);
  const token = event.url.searchParams.get("t") ?? "";
  const payload = verifierTokenVoyageur(token);
  if (!payload) {
    return { d, langue, token: "", invalide: true, etats: [], fenetre: null };
  }

  const maintenant = new Date().toISOString();
  const reservations = new DrizzleReservationRepository();
  const [reservation, logement] = await Promise.all([
    reservations.trouverParId(payload.tenantId, payload.reservationId),
    new DrizzleLogementRepository().trouverParId(
      payload.tenantId,
      payload.logementId,
    ),
  ]);
  if (!reservation || !logement) {
    return { d, langue, token, invalide: true, etats: [], fenetre: null };
  }

  const cloture = await clotureDeSejour(payload.tenantId, reservation.id);
  const decision = actionAutorisee({
    reservation: {
      debut: reservation.debut,
      fin: reservation.fin,
      statut: reservation.statut,
    },
    logement: {
      checkinHeure: logement.checkinHeure,
      checkoutHeure: logement.checkoutHeure,
    },
    cloture,
    maintenant,
  });

  const fenetre = fenetreSejour({
    reservation: {
      debut: reservation.debut,
      fin: reservation.fin,
      statut: reservation.statut,
    },
    logement: {
      checkinHeure: logement.checkinHeure,
      checkoutHeure: logement.checkoutHeure,
    },
    cloture,
  });

  const [etatsBruts, droits, box] = await Promise.all([
    new DrizzleEtatsHaRepository().listerPourLogement(
      payload.tenantId,
      logement.id,
    ),
    new DrizzleDroitsHaRepository().lister(
      payload.tenantId,
      logement.id,
      "voyageur",
    ),
    resoudreBoxDuLogement(payload.tenantId, logement.id).catch(() => null),
  ]);

  const capacitesDuProfil = new Set(
    droits
      .filter((droit) => droit.niveau === "action")
      .map((droit) => `${droit.capacite}:${droit.cible}`),
  );

  // Cache 30 s (T027) : la fenêtre, elle, n'est jamais cachée — `decision` et
  // `fenetre` viennent d'être recalculées à l'instant ci-dessus.
  const cibles = etatsBruts.map((etat) => etat.cible);
  const etatsFrais = cacheEtatsHa.lire(payload.tenantId, logement.id);
  if (!etatsFrais && box && cibles.length > 0) {
    void etatsFraisPourLogement({
      tenantId: payload.tenantId,
      logementId: logement.id,
      boxId: box.boxId,
      cibles,
    }).catch(() => {});
  }
  const etatsAffiches = fusionnerEtatsFrais(etatsBruts, etatsFrais, maintenant);

  const etats = etatsAffiches.map((etat) => {
    const affichable = etatAffichable({
      valeur: etat.valeur,
      constateLe: etat.constateLe,
      maintenant,
    });
    return {
      cible: etat.cible,
      capacite: etat.capacite,
      valeur: affichable?.valeur ?? null,
      age: affichable ? formaterAge(d, affichable.ageS) : d.jamaisRecu,
      periem: affichable?.periem ?? true,
      // Hors fenêtre, on ne propose même pas le bouton : un bouton qui refuse
      // est pire qu'une absence expliquée.
      pilotable:
        decision.autorisee &&
        capacitesDuProfil.has(`${etat.capacite}:${etat.cible}`),
      ref: crypto.randomUUID(),
    };
  });

  return {
    d,
    langue,
    token,
    invalide: false,
    logement: { nom: logement.nom },
    etats,
    box: box ? { boxId: box.boxId } : null,
    fenetre: {
      valideDe: fenetre.valideDe,
      valideA: fenetre.valideA,
      motif: fenetre.motif,
      ouverte: decision.autorisee,
      // Distingue « pas encore commencé », « clôturé », « annulé » : un seul
      // message « hors séjour » serait faux dans deux cas sur trois.
      raison:
        fenetre.motif === "annulee"
          ? d.sejourAnnule
          : fenetre.motif === "cloturee"
            ? d.sejourCloture
            : d.horsFenetre,
    },
  };
};

export const actions = {
  commander: async (event) => {
    const donnees = await event.request.formData();
    const token = texte(donnees, "token");
    const payload = verifierTokenVoyageur(token);
    if (!payload) return { ok: false, erreur: "refuse" as const };

    const capacite = texte(donnees, "capacite");
    const cible = texte(donnees, "cible");
    const ref = texte(donnees, "ref") || crypto.randomUUID();
    const valeurBrute = texte(donnees, "valeur");
    const valeur =
      valeurBrute === "true"
        ? true
        : valeurBrute === "false"
          ? false
          : Number(valeurBrute);

    try {
      const resultat = await commanderDepuisLcd(
        {
          tenantId: payload.tenantId,
          logementId: payload.logementId,
          capacite,
          cible,
          valeur,
          acteur: `voyageur:${payload.reservationId}`,
          profil: "voyageur",
          // La porte exige une confirmation explicite : la case
          // « Je confirme » du formulaire la porte.
          confirme: donnees.get("confirme") === "on",
          sejour: {
            reservationId: payload.reservationId,
            logementId: payload.logementId,
          },
        },
        ref,
      );
      return { ok: resultat.outcome === "performed", resultat };
    } catch (erreur) {
      if (isRedirect(erreur)) throw erreur;
      logErreur("voyageur.ha.commander", erreur, {
        tenantId: payload.tenantId,
        capacite,
      });
      return { ok: false, erreur: "echec" as const };
    }
  },
} satisfies Actions;
