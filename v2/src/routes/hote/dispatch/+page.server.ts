import { isRedirect, redirect } from "@sveltejs/kit";
import { ProposerDispatch, RetirerDispatch } from "@/application/use-cases/dispatch";
import { ajouterJours } from "@/domain/calendrier";
import { dispatchActif } from "@/domain/dispatch";
import { ErreurMetier } from "@/domain/erreurs";
import { filtrerParPerimetre } from "@/domain/perimetre";
import {
  prestataireCompatible,
  trierPrestataires,
  type ProfilPrestataire,
} from "@/domain/prestataire";
import { withTenant } from "@/infrastructure/db/client";
import { DrizzleDispatchRepository } from "@/infrastructure/db/repositories/dispatch-repository";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { DrizzleMissionRepository } from "@/infrastructure/db/repositories/mission-repository";
import { DrizzlePrestataireRepository } from "@/infrastructure/db/repositories/prestataire-repository";
import { DrizzleUserRepository } from "@/infrastructure/db/repositories/user-repository";
import { DrizzleZoneRepository } from "@/infrastructure/db/repositories/zone-repository";
import { auditLogs } from "@/infrastructure/db/schema";
import { logErreur } from "@/lib/logger";
import { exigerConfirmation } from "@/lib/server/confirmation";
import { perimetreDeSession } from "@/lib/server/perimetre";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import { echecSaisie } from "@/lib/server/saisie";
import type { Actions, PageServerLoad } from "./$types";
import { langueRequete } from "@/lib/server/langue";
import { traductionsDispatch } from "@/lib/i18n-dispatch";
import { traductionsZones } from "@/lib/i18n-zones";
import { traductionsNavigation } from "@/lib/i18n-nav";

function texte(donnees: FormData, nom: string): string {
  return String(donnees.get(nom) ?? "").trim();
}

export const load: PageServerLoad = async (event) => {
  const langue = langueRequete(event);

  const t = traductionsDispatch(langue);
  const tz = traductionsZones(langue);
  const tNav = traductionsNavigation(langue);
  const session = requireRole(event, ["admin", "hote"]);
  const tenantId = tenantIdDeSession(session);
  const debut = new Date().toISOString().slice(0, 10);
  const fin = ajouterJours(debut, 90);

  const [
    missionsBrutes,
    logements,
    prestataires,
    annuaire,
    dispatches,
    zones,
    affectations,
  ] = await Promise.all([
    new DrizzleMissionRepository().listerParMois(tenantId, debut, fin),
    filtrerParPerimetre(
      await perimetreDeSession(session, tenantId),
      await new DrizzleLogementRepository().listerParTenant(tenantId),
    ),
    new DrizzleUserRepository().listerParRole(tenantId, "presta"),
    new DrizzlePrestataireRepository().lister(tenantId),
    new DrizzleDispatchRepository().listerParTenant(tenantId),
    new DrizzleZoneRepository().lister(tenantId),
    new DrizzleLogementRepository().listerZones(tenantId),
  ]);

  // FR-051 : le dispatch se filtre par zone opérationnelle.
  const zoneDemandee = event.url.searchParams.get("zone") ?? "";
  const zone = zones.some((entree) => entree.id === zoneDemandee)
    ? zoneDemandee
    : "";
  const logementsZone = new Set(
    affectations
      .filter((affectation) => affectation.zoneId === zone)
      .map((affectation) => affectation.id),
  );
  const missions = zone
    ? missionsBrutes.filter((mission) => logementsZone.has(mission.logementId))
    : missionsBrutes;

  const parLogement = new Map(logements.map((logement) => [logement.id, logement]));
  const parUser = new Map(prestataires.map((utilisateur) => [utilisateur.id, utilisateur]));
  const parMission = new Map(missions.map((mission) => [mission.id, mission]));
  const actives = new Map<string, (typeof dispatches)[number]>();
  for (const dispatch of dispatches) {
    if (dispatchActif(dispatch.statut)) actives.set(dispatch.missionId, dispatch);
  }
  const aujourdHui = new Date().toISOString().slice(0, 10);
  const zoneParLogement = new Map(
    affectations.map((affectation) => [affectation.id, affectation.zoneId]),
  );
  const candidatsPour = (mission: {
    type: string;
    logementId: string;
  }): ProfilPrestataire[] =>
    trierPrestataires(
      annuaire.filter((profil) =>
        prestataireCompatible(profil, {
          type: mission.type,
          zoneId: zoneParLogement.get(mission.logementId) ?? null,
          aujourdHui,
        }),
      ),
    );

  return { t, tz, tNav,
    langue,
    zones: zones.map((entree) => ({ id: entree.id, nom: entree.nom })),
    zone,
    prestataires: prestataires.map((utilisateur) => ({
      id: utilisateur.id,
      name: utilisateur.name,
    })),
    annuaire: annuaire.length,
    missions: missions.map((mission) => {
      const active = actives.get(mission.id);
      return {
        id: mission.id,
        ref: mission.ref,
        type: mission.type,
        statut: mission.statut,
        logement: parLogement.get(mission.logementId)?.nom ?? "—",
        date: mission.date,
        heure: mission.heure,
        assigne: parUser.get(mission.assignedUserId)?.name ?? mission.assignedUserId,
        dispatchable: mission.statut === "planifiee" || mission.statut === "en_cours",
        active: active
          ? {
              id: active.id,
              statut: active.statut,
              prestataire: parUser.get(active.prestataireId)?.name ?? active.prestataireId,
            }
          : null,
        candidats: candidatsPour(mission).map((profil) => ({
          id: profil.userId,
          nom: profil.nom,
          specialites: profil.specialites,
          tarifHoraireCentimes: profil.tarifHoraireCentimes,
        })),
        refOffre: `DSP-${crypto.randomUUID()}`,
      };
    }),
    historique: dispatches.map((dispatch) => ({
      id: dispatch.id,
      ref: dispatch.ref,
      mission: parMission.get(dispatch.missionId)?.ref ?? dispatch.missionId.slice(0, 8),
      prestataire: parUser.get(dispatch.prestataireId)?.name ?? dispatch.prestataireId,
      message: dispatch.message,
      statut: dispatch.statut,
    })),
    ok: event.url.searchParams.get("ok"),
    erreur: event.url.searchParams.get("erreur"),
  };
};

export const actions = {
  proposer: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();

    try {
      const dispatch = await new ProposerDispatch(
        new DrizzleDispatchRepository(),
        new DrizzleMissionRepository(),
        new DrizzleUserRepository(),
        new DrizzlePrestataireRepository(),
        new DrizzleLogementRepository(),
      ).executer({
        tenantId,
        missionId: texte(donnees, "missionId"),
        prestataireId: texte(donnees, "prestataireId"),
        ref: texte(donnees, "ref") || `DSP-${crypto.randomUUID()}`,
        message: texte(donnees, "message"),
      });

      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.id,
          action: "dispatch.proposer",
          cible: dispatch.id,
          ref: dispatch.ref,
          payload: { missionId: dispatch.missionId, prestataireId: dispatch.prestataireId },
        }),
      );
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (error instanceof ErreurMetier) {
        return echecSaisie(donnees, error.message);
      }
      logErreur("dispatch.proposer", error, { tenantId });
      return echecSaisie(donnees, "inattendu", { statut: 500 });
    }

    redirect(303, "/hote/dispatch?ok=propose");
  },

  retirer: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const id = texte(donnees, "id");

    // Deux étapes (FR-039) : sans `confirmation`, l'offre reste en place.
    exigerConfirmation(donnees, {
      action: "retirer",
      retour: "/hote/dispatch",
      cible: id,
    });

    try {
      const dispatch = await new RetirerDispatch(
        new DrizzleDispatchRepository(),
      ).executer(tenantId, id);

      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.id,
          action: "dispatch.retirer",
          cible: dispatch.id,
          ref: dispatch.ref,
          payload: { missionId: dispatch.missionId },
        }),
      );
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (error instanceof ErreurMetier) {
        return echecSaisie(donnees, error.message);
      }
      logErreur("dispatch.retirer", error, { tenantId, cible: id });
      return echecSaisie(donnees, "inattendu", { statut: 500 });
    }

    redirect(303, "/hote/dispatch?ok=retire");
  },
} satisfies Actions;
