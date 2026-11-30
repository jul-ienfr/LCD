import { isRedirect, redirect } from "@sveltejs/kit";
import { ErreurMetier } from "@/domain/erreurs";
import { validerZone } from "@/domain/zone";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { DrizzleZoneRepository } from "@/infrastructure/db/repositories/zone-repository";
import { traductionsZones } from "@/lib/i18n-zones";
import { logErreur } from "@/lib/logger";
import { logAudit } from "@/lib/server/audit";
import { exigerConfirmation } from "@/lib/server/confirmation";
import { langueRequete } from "@/lib/server/langue";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import type { Actions, PageServerLoad } from "./$types";

function texte(donnees: FormData, nom: string): string {
  return String(donnees.get(nom) ?? "").trim();
}

function retour(suffixe: string): never {
  redirect(303, `/hote/zones?${suffixe}`);
}

export const load: PageServerLoad = async (event) => {
  const session = requireRole(event, ["admin", "hote"]);
  const tenantId = tenantIdDeSession(session);
  const langue = langueRequete(event);
  const t = traductionsZones(langue);

  const [zones, logements] = await Promise.all([
    new DrizzleZoneRepository().lister(tenantId),
    new DrizzleLogementRepository().listerZones(tenantId),
  ]);

  const compte = new Map<string, number>();
  for (const logement of logements) {
    if (logement.zoneId) {
      compte.set(logement.zoneId, (compte.get(logement.zoneId) ?? 0) + 1);
    }
  }

  return {
    t,
    langue,
    zones: zones.map((zone) => ({
      id: zone.id,
      nom: zone.nom,
      couleur: zone.couleur,
      description: zone.description,
      logements: compte.get(zone.id) ?? 0,
    })),
    logements: logements
      .map((logement) => ({
        id: logement.id,
        nom: logement.nom,
        code: logement.code,
        zoneId: logement.zoneId,
      }))
      .sort((a, b) => a.nom.localeCompare(b.nom, "fr")),
    ok: event.url.searchParams.get("ok"),
    erreur: event.url.searchParams.get("erreur"),
  };
};

export const actions = {
  creer: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();

    try {
      const input = {
        tenantId,
        nom: texte(donnees, "nom"),
        couleur: texte(donnees, "couleur") || null,
        description: texte(donnees, "description") || null,
      };
      validerZone(input);
      const zone = await new DrizzleZoneRepository().creer(input);
      await logAudit(event, {
        action: "zone.creer",
        cible: zone.id,
        payload: { nom: zone.nom },
      });
    } catch (erreur) {
      if (isRedirect(erreur)) throw erreur;
      if (erreur instanceof ErreurMetier) {
        return {
          statut: 400,
          erreur: erreur.message,
        };
      }
      logErreur("zones.creer", erreur, { tenantId });
      return { statut: 500, erreur: "inattendu" };
    }
    retour("ok=enregistre");
  },

  supprimer: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const id = texte(donnees, "id");
    exigerConfirmation(donnees, {
      action: "supprimer",
      retour: "/hote/zones",
      cible: id,
    });

    try {
      await new DrizzleZoneRepository().supprimer(tenantId, id);
      await logAudit(event, { action: "zone.supprimer", cible: id });
    } catch (erreur) {
      logErreur("zones.supprimer", erreur, { tenantId, id });
      retour("erreur=inattendu");
    }
    retour("ok=supprime");
  },

  assigner: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const logementId = texte(donnees, "logementId");
    const zoneId = texte(donnees, "zoneId") || null;

    try {
      await new DrizzleLogementRepository().assignerZone(
        tenantId,
        logementId,
        zoneId,
      );
      await logAudit(event, {
        action: "zone.assigner",
        cible: logementId,
        payload: { zoneId },
      });
    } catch (erreur) {
      if (isRedirect(erreur)) throw erreur;
      if (erreur instanceof ErreurMetier) {
        return { statut: 400, erreur: erreur.message };
      }
      logErreur("zones.assigner", erreur, { tenantId, logementId });
      retour("erreur=inattendu");
    }
    retour("ok=enregistre");
  },
} satisfies Actions;
