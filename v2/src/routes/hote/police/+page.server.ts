import { filtrerParPerimetre } from "@/domain/perimetre";
import { DrizzleFichesPoliceRepository } from "@/infrastructure/db/repositories/fiches-police-repository";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { DrizzleReservationRepository } from "@/infrastructure/db/repositories/reservation-repository";
import { traductionsConformite } from "@/lib/i18n-conformite";
import { perimetreDeSession } from "@/lib/server/perimetre";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import type { PageServerLoad } from "./$types";
import { langueRequete } from "@/lib/server/langue";
import { traductionsNavigation } from "@/lib/i18n-nav";

export const load: PageServerLoad = async (event) => {
  const langue = langueRequete(event);
  const t = traductionsConformite(langueRequete(event));
  const tNav = traductionsNavigation(langueRequete(event));
  const session = requireRole(event, ["admin", "hote"]);
  const tenantId = tenantIdDeSession(session);

  const [fiches, logements] = await Promise.all([
    new DrizzleFichesPoliceRepository().lister(tenantId, 200),
    filtrerParPerimetre(
      await perimetreDeSession(session, tenantId),
      await new DrizzleLogementRepository().listerParTenant(tenantId),
    ),
  ]);

  // FR-026 : on ne charge que les réservations réellement référencées par
  // les fiches affichées, pas l'historique complet du tenant.
  const reservations = await new DrizzleReservationRepository().listerParIds(
    tenantId,
    fiches.map((fiche) => fiche.reservationId),
  );
  const nomLogement = new Map(logements.map((logement) => [logement.id, logement.nom]));
  const refSejour = new Map(reservations.map((reservation) => [reservation.id, reservation.ref]));

  return { tNav,
    t: traductionsConformite(langueRequete(event)),
    fiches: fiches.map((fiche) => ({
      id: fiche.id,
      sejour: refSejour.get(fiche.reservationId) ?? "—",
      logement: nomLogement.get(fiche.logementId) ?? "—",
      personne: `${fiche.prenoms} ${fiche.nom}`,
      nationalite: fiche.nationalite,
      naissance: fiche.dateNaissance,
      lieuNaissance: fiche.lieuNaissance,
      telephone: fiche.telephone,
      domicile: fiche.domicile,
      recue: fiche.createdAt.toISOString().slice(0, 10),
      purge: fiche.purgeAt.toISOString().slice(0, 10),
    })),
  };
};
