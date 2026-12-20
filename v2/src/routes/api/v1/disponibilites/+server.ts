import { ajouterJours, dateIsoValide, nuitsEntre } from "@/domain/calendrier";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { DrizzleReservationRepository } from "@/infrastructure/db/repositories/reservation-repository";
import { authentifierApi, erreurApi } from "@/lib/server/api-auth";
import { langueRequete } from "@/lib/server/langue";
import { traductionsPlanning } from "@/lib/i18n-planning";
import { traductionsApiInterne } from "@/lib/i18n-api-interne";
import { formaterMessage as tf } from "@/lib/i18n/message";
import {
  dateRequise,
  erreurInterne,
  parametreRequis,
  reponseObjet,
} from "@/lib/server/api-v1";
import type { RequestHandler } from "./$types";

const FENETRE_MAX_JOURS = 366;

export const GET: RequestHandler = async (event) => {
  const { request, url, locals } = event;
  const langue = langueRequete(event);
  const t = traductionsPlanning(langue);
  const tApi = traductionsApiInterne(langue);
  const auth = await authentifierApi({ request, url, locals }, "disponibilites:lire");
  if (!auth.ok) return auth.reponse;

  const logementId = parametreRequis(
    url,
    "logementId",
    auth.requestId,
    auth.headers,
    100,
    langue,
  );
  if (logementId instanceof Response) return logementId;
  const debut = dateRequise(
    url,
    "debut",
    auth.requestId,
    auth.headers,
    dateIsoValide,
    langue,
  );
  if (debut instanceof Response) return debut;
  const fin = dateRequise(
    url,
    "fin",
    auth.requestId,
    auth.headers,
    dateIsoValide,
    langue,
  );
  if (fin instanceof Response) return fin;

  const nuits = nuitsEntre(debut, fin);
  if (nuits <= 0 || nuits > FENETRE_MAX_JOURS) {
    return erreurApi(
      400,
      "parametre_invalide",
      tf(tApi.fenetreNuits, { max: FENETRE_MAX_JOURS }, langue),
      auth.requestId,
      auth.headers,
    );
  }

  try {
    const logement = await new DrizzleLogementRepository().trouverParId(
      auth.cle.tenantId,
      logementId,
    );
    if (!logement) {
      return erreurApi(
        404,
        "introuvable",
        t.calLogementIntrouvable,
        auth.requestId,
        auth.headers,
      );
    }

    // FR-026 : chargement borné à la fenêtre demandée (366 nuits max) au
    // lieu de tout l'historique du tenant.
    const reservations = await new DrizzleReservationRepository().listerParMois(
      auth.cle.tenantId,
      debut,
      fin,
    );
    const occupants = reservations.filter(
      (reservation) =>
        reservation.logementId === logementId &&
        reservation.statut !== "annulee" &&
        reservation.fin > debut &&
        reservation.debut < fin,
    );

    const jours: { date: string; disponible: boolean }[] = [];
    for (let date = debut; date < fin; date = ajouterJours(date, 1)) {
      const occupe = occupants.some(
        (reservation) =>
          reservation.debut <= date && date < reservation.fin,
      );
      jours.push({ date, disponible: !occupe });
    }

    return reponseObjet(
      { logementId, debut, fin, jours },
      auth.requestId,
      auth.headers,
    );
  } catch (erreur) {
    return erreurInterne(auth.requestId, auth.headers, erreur, langue);
  }
};


