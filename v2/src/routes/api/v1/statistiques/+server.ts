/**
 * API v1 — statistiques par logement.
 *
 * Lecture seule, scope `statistiques:lire`. La période s'exprime comme pour
 * les exports : `?debut=AAAA-MM-JJ&fin=AAAA-MM-JJ` ou `?mois=AAAA-MM`.
 * Les montants sont en centimes entiers ; les taux sont des nombres 0–1.
 */
import { filtrerParPerimetre, perimetreTenant } from "@/domain/perimetre";
import { calculerIndicateurs } from "@/domain/statistiques";
import { DrizzleBlocageRepository } from "@/infrastructure/db/repositories/blocage-repository";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { DrizzleRapportsRepository } from "@/infrastructure/db/repositories/rapports-repository";
import { authentifierApi } from "@/lib/server/api-auth";
import { langueRequeteApi } from "@/lib/server/langue";
import { erreurInterne } from "@/lib/server/api-v1";
import { periodeExportDepuisUrl } from "@/lib/server/periode-export";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ request, url, locals, cookies }) => {
  const langue = langueRequeteApi({ request, url, cookies });
  const auth = await authentifierApi(
    { request, url, locals },
    "statistiques:lire",
  );
  if (!auth.ok) return auth.reponse;

  try {
    const periode = periodeExportDepuisUrl(url);
    const tenantId = auth.cle.tenantId;
    // Une clé API porte l'accès au tenant, pas le périmètre d'un utilisateur.
    const perimetre = perimetreTenant();
    const [logementsBruts, reservationsBrutes, blocagesBruts] =
      await Promise.all([
        new DrizzleLogementRepository().listerParTenant(tenantId),
        new DrizzleRapportsRepository().listerReservationsPeriode(
          tenantId,
          periode.debut,
          periode.finExclue,
        ),
        new DrizzleBlocageRepository().listerParMois(
          tenantId,
          periode.debut,
          periode.finExclue,
        ),
      ]);

    const logements = filtrerParPerimetre(perimetre, logementsBruts).filter(
      (logement) => logement.statut === "actif",
    );
    const idsLogements = new Set(logements.map((logement) => logement.id));
    const reservations = reservationsBrutes
      .filter((reservation) => idsLogements.has(reservation.logementId))
      .map((reservation) => ({
        id: reservation.id,
        logementId: reservation.logementId,
        debut: reservation.debut,
        fin: reservation.fin,
        statut: reservation.statut,
        montantCentimes: reservation.montantCentimes,
        source: reservation.source,
      }));
    const blocages = blocagesBruts
      .filter((blocage) => idsLogements.has(blocage.logementId))
      .map((blocage) => ({
        logementId: blocage.logementId,
        debut: blocage.debut,
        fin: blocage.fin,
      }));

    const global = calculerIndicateurs({
      periode: { debut: periode.debut, fin: periode.finExclue },
      logementsActifs: logements.length,
      reservations,
      blocages,
    });

    const lignes = logements.map((logement) => {
      const indicateurs = calculerIndicateurs({
        periode: { debut: periode.debut, fin: periode.finExclue },
        logementsActifs: 1,
        reservations: reservations.filter(
          (reservation) => reservation.logementId === logement.id,
        ),
        blocages: blocages.filter(
          (blocage) => blocage.logementId === logement.id,
        ),
      });
      return {
        logementId: logement.id,
        logementCode: logement.code,
        logementNom: logement.nom,
        nuitsVendues: indicateurs.nuitsVendues,
        nuitsDisponibles: indicateurs.nuitsDisponibles,
        tauxOccupation: indicateurs.tauxOccupation,
        caCentimes: indicateurs.caCentimes,
        adrCentimes: indicateurs.adrCentimes,
        revparCentimes: indicateurs.revparCentimes,
        sejours: indicateurs.sejours,
        annulations: indicateurs.annulations,
        tauxAnnulation: indicateurs.tauxAnnulation,
      };
    });

    return new Response(
      JSON.stringify({
        data: {
          periode: {
            debut: periode.debut,
            fin: periode.finIncluse,
            libelle: periode.libelle,
          },
          global: {
            logementsActifs: logements.length,
            nuitsVendues: global.nuitsVendues,
            nuitsDisponibles: global.nuitsDisponibles,
            tauxOccupation: global.tauxOccupation,
            caCentimes: global.caCentimes,
            adrCentimes: global.adrCentimes,
            revparCentimes: global.revparCentimes,
            sejours: global.sejours,
            annulations: global.annulations,
            tauxAnnulation: global.tauxAnnulation,
          },
          logements: lignes,
        },
      }),
      {
        status: 200,
        headers: {
          ...auth.headers,
          "content-type": "application/json; charset=utf-8",
          "cache-control": "private, no-store",
        },
      },
    );
  } catch (erreur) {
    return erreurInterne(auth.requestId, auth.headers, erreur, langue);
  }
};
