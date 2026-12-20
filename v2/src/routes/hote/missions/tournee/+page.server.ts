import { dateIsoValide } from "@/domain/calendrier";
import { filtrerParPerimetre } from "@/domain/perimetre";
import { dureePrevueMinutes } from "@/domain/pointage";
import { optimiserTournee } from "@/domain/tournee";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { DrizzleMissionRepository } from "@/infrastructure/db/repositories/mission-repository";
import { DrizzleUserRepository } from "@/infrastructure/db/repositories/user-repository";
import { DrizzleZoneRepository } from "@/infrastructure/db/repositories/zone-repository";
import { jourParis } from "@/lib/date-paris";
import { langueRequete } from "@/lib/server/langue";
import { perimetreDeSession } from "@/lib/server/perimetre";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import type { PageServerLoad } from "./$types";
import { traductionsTournee } from "@/lib/i18n-tournee";

/**
 * FR-056 — tournée du jour : ordre proposé des interventions d'un
 * prestataire (ou de tous), à partir des zones, adresses et heures fixes.
 */
export const load: PageServerLoad = async (event) => {
  const langue = langueRequete(event);
  const t = traductionsTournee(langueRequete(event));
  const session = requireRole(event, ["admin", "hote"]);
  const tenantId = tenantIdDeSession(session);
  const params = event.url.searchParams;
  const dateDemandee = params.get("date");
  const date =
    dateDemandee && dateIsoValide(dateDemandee) ? dateDemandee : jourParis();
  const prestataireDemande = params.get("prestataire") ?? "";

  const [missionsJour, logements, prestataires, zones] = await Promise.all([
    new DrizzleMissionRepository().listerParMois(tenantId, date, date),
    filtrerParPerimetre(
      await perimetreDeSession(session, tenantId),
      await new DrizzleLogementRepository().listerParTenant(tenantId),
    ),
    new DrizzleUserRepository().listerParRole(tenantId, "presta"),
    new DrizzleZoneRepository().lister(tenantId),
  ]);

  const prestataire =
    prestataires.find((entree) => entree.id === prestataireDemande)?.id ?? "";
  const parLogement = new Map(logements.map((entree) => [entree.id, entree]));
  const parPrestataire = new Map(
    prestataires.map((entree) => [entree.id, entree.name]),
  );
  const parZone = new Map(zones.map((entree) => [entree.id, entree.nom]));

  const missions = missionsJour.filter(
    (mission) =>
      mission.statut !== "annulee" &&
      (!prestataire || mission.assignedUserId === prestataire),
  );

  const tournee = optimiserTournee(
    missions.map((mission) => {
      const logement = parLogement.get(mission.logementId);
      return {
        id: mission.id,
        logementId: mission.logementId,
        adresse: logement?.adresse ?? null,
        zoneId: logement?.zoneId ?? null,
        heure: mission.heure,
        dureeMinutes: dureePrevueMinutes(
          mission.type,
          mission.dureePrevueMinutes,
        ),
      };
    }),
  );

  const parMission = new Map(missions.map((mission) => [mission.id, mission]));
  const etapes = tournee.etapes.map((etape) => {
    const mission = parMission.get(etape.id)!;
    const logement = parLogement.get(mission.logementId);
    return {
      ...etape,
      ref: mission.ref,
      type: mission.type,
      statut: mission.statut,
      prestataire: parPrestataire.get(mission.assignedUserId) ?? "—",
      logementNom: logement?.nom ?? "—",
      logementCode: logement?.code ?? "—",
      zoneNom: logement?.zoneId ? (parZone.get(logement.zoneId) ?? null) : null,
      adresse: logement?.adresse ?? null,
    };
  });

  return { t,
    langue: langueRequete(event),
    date,
    prestataire,
    prestataires,
    etapes,
    fin: tournee.fin,
    trajetTotalMinutes: tournee.trajetTotalMinutes,
    enRetard: tournee.enRetard,
  };
};
