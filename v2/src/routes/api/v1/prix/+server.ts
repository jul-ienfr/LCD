import { dateIsoValide, nuitsEntre } from "@/domain/calendrier";
import { DrizzleTarifRepository } from "@/infrastructure/db/repositories/tarif-repository";
import { authentifierApi, erreurApi } from "@/lib/server/api-auth";
import { langueRequeteApi } from "@/lib/server/langue";
import { traductionsApiInterne } from "@/lib/i18n-api-interne";
import {
  dateRequise,
  erreurInterne,
  parametreRequis,
  reponseListe,
} from "@/lib/server/api-v1";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ request, url, locals, cookies }) => {
  const langue = langueRequeteApi({ request, url, cookies });
  const tApi = traductionsApiInterne(langue);
  const auth = await authentifierApi({ request, url, locals }, "prix:lire");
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
  if (nuitsEntre(debut, fin) <= 0) {
    return erreurApi(
      400,
      "parametre_invalide",
      tApi.dateFinApresDebut,
      auth.requestId,
      auth.headers,
    );
  }

  try {
    const tarifs = await new DrizzleTarifRepository().listerParMois(
      auth.cle.tenantId,
      logementId,
      debut,
      fin,
      url.searchParams.get("planTarifaireId")?.trim() || undefined,
    );
    return reponseListe(
      url,
      tarifs.map((tarif) => ({
        date: tarif.date,
        logementId: tarif.logementId,
        prixCentimes: tarif.prixCentimes,
        prixParPersonneCentimes: tarif.prixParPersonneCentimes,
        personnesIncluses: tarif.personnesIncluses,
        source: tarif.source,
      })),
      auth.requestId,
      auth.headers,
    );
  } catch (erreur) {
    return erreurInterne(auth.requestId, auth.headers, erreur, langue);
  }
};


