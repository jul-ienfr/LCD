import { fail, isRedirect, redirect } from "@sveltejs/kit";
import {
  niveauAccesValide,
  porteeLogementsValide,
} from "@/domain/perimetre";
import { withTenant } from "@/infrastructure/db/client";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { DrizzlePerimetreRepository } from "@/infrastructure/db/repositories/perimetre-repository";
import { DrizzleUserRepository } from "@/infrastructure/db/repositories/user-repository";
import { auditLogs } from "@/infrastructure/db/schema";
import { traductionsPerimetre } from "@/lib/i18n-perimetre";
import { logErreur } from "@/lib/logger";
import { exigerConfirmation } from "@/lib/server/confirmation";
import { resoudrePortee } from "@/lib/server/perimetre";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import type { Actions, PageServerLoad } from "./$types";
import { langueRequete } from "@/lib/server/langue";

function texte(donnees: FormData, nom: string): string {
  return String(donnees.get(nom) ?? "").trim();
}

/**
 * Écran d'administration du périmètre : portée de chaque compte, droits
 * directs, groupes (membres + logements). Réservé aux administrateurs.
 */
export const load: PageServerLoad = async (event) => {
  const session = requireRole(event, ["admin"]);
  const tenantId = tenantIdDeSession(session);
  const langue = langueRequete(event);
  const t = traductionsPerimetre(langue);

  const repo = new DrizzlePerimetreRepository();
  const [utilisateurs, logements, groupes, portees, attributions] =
    await Promise.all([
      new DrizzleUserRepository().listerParTenant(tenantId),
      new DrizzleLogementRepository().listerParTenant(tenantId),
      repo.listerGroupes(tenantId),
      repo.listerPortees(tenantId),
      repo.listerAttributions(tenantId),
    ]);

  const parUser = new Map(utilisateurs.map((u) => [u.id, u]));
  const parLogement = new Map(logements.map((l) => [l.id, l]));
  // Lectures groupées : avec 750 comptes, une requête par compte ferait 1 500
  // allers-retours pour afficher une seule page (FR-026).
  const porteeParUser = new Map(
    portees.map((ligne) => [ligne.userId, ligne.portee]),
  );
  const droitsParUser = new Map<string, typeof attributions>();
  for (const droit of attributions) {
    const liste = droitsParUser.get(droit.userId) ?? [];
    liste.push(droit);
    droitsParUser.set(droit.userId, liste);
  }

  const comptes = utilisateurs
    .filter((utilisateur) => utilisateur.actif)
    .map((utilisateur) => {
      const { portee, forcee } = resoudrePortee(
        utilisateur.role,
        porteeParUser.get(utilisateur.id) ?? "tenant",
      );
      const directes =
        portee === "restreinte"
          ? (droitsParUser.get(utilisateur.id) ?? [])
          : [];
      const viaGroupes = groupes
        .filter(
          (groupe) => groupe.actif && groupe.membres.includes(utilisateur.id),
        )
        .flatMap((groupe) =>
          groupe.logements.map((droit) => ({
            logementId: droit.logementId,
            niveau: droit.niveau,
            groupe: groupe.nom,
          })),
        );
      return {
        id: utilisateur.id,
        nom: utilisateur.name,
        email: utilisateur.email,
        role: utilisateur.role,
        portee,
        porteeForcee: forcee,
        droits: directes.map((droit) => ({
          logementId: droit.logementId,
          niveau: droit.niveau,
          logement: parLogement.get(droit.logementId)?.nom ?? droit.logementId,
        })),
        viaGroupes: viaGroupes.map((droit) => ({
          ...droit,
          logement: parLogement.get(droit.logementId)?.nom ?? droit.logementId,
        })),
      };
    });

  return {
    langue,
    t,
    comptes,
    logements: logements.map((logement) => ({
      id: logement.id,
      nom: logement.nom,
      code: logement.code,
    })),
    groupes: groupes.map((groupe) => ({
      id: groupe.id,
      nom: groupe.nom,
      description: groupe.description,
      actif: groupe.actif,
      membres: groupe.membres.map((userId) => ({
        id: userId,
        nom: parUser.get(userId)?.name ?? userId,
        email: parUser.get(userId)?.email ?? "",
      })),
      logements: groupe.logements.map((droit) => ({
        logementId: droit.logementId,
        niveau: droit.niveau,
        nom: parLogement.get(droit.logementId)?.nom ?? droit.logementId,
      })),
    })),
    ok: event.url.searchParams.get("ok"),
    erreur: event.url.searchParams.get("erreur"),
  };
};

function compteAdministrateur(role: string): boolean {
  return role === "admin" || role === "super_admin";
}

/**
 * Vérifie qu'un compte et un logement appartiennent bien à l'espace avant
 * d'écrire un rattachement. Les clés étrangères ne portent pas le tenant :
 * un identifiant d'un autre espace posté à la main passerait la FK sans ce
 * contrôle, et laisserait une ligne pointant hors de l'espace.
 */
async function ciblesDuTenant(
  tenantId: string,
  ids: { userId?: string; logementId?: string },
): Promise<{ compteOk: boolean; logementOk: boolean }> {
  const [compte, logement] = await Promise.all([
    ids.userId
      ? new DrizzleUserRepository().trouverParId(tenantId, ids.userId)
      : Promise.resolve(null),
    ids.logementId
      ? new DrizzleLogementRepository().trouverParId(tenantId, ids.logementId)
      : Promise.resolve(null),
  ]);
  return {
    compteOk: ids.userId ? compte !== null : true,
    logementOk: ids.logementId ? logement !== null : true,
  };
}

async function groupeDuTenant(
  tenantId: string,
  groupeId: string,
): Promise<boolean> {
  return (await new DrizzlePerimetreRepository().listerGroupes(tenantId)).some(
    (groupe) => groupe.id === groupeId,
  );
}

export const actions = {
  portee: async (event) => {
    const langue = langueRequete(event);
    const t = traductionsPerimetre(langue);
    const session = requireRole(event, ["admin"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const userId = texte(donnees, "userId");
    const portee = texte(donnees, "portee");

    if (!porteeLogementsValide(portee)) {
      return fail(400, { message: t.erreurPortee });
    }
    const cible = await new DrizzleUserRepository().trouverParId(
      tenantId,
      userId,
    );
    if (!cible) return fail(404, { message: t.erreurCompte });
    if (compteAdministrateur(cible.role)) {
      return fail(400, {
        message: t.erreurAdminParc,
      });
    }

    try {
      await new DrizzlePerimetreRepository().definirPortee(
        tenantId,
        userId,
        portee,
      );
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "perimetre.portee",
          cible: userId,
          ref: cible.email,
          payload: { portee },
        }),
      );
    } catch (error) {
      if (isRedirect(error)) throw error;
      logErreur("perimetre.portee", error, { tenantId, userId });
      return fail(500, { message: t.erreurInattendue });
    }
    redirect(303, "/hote/perimetre?ok=portee");
  },

  attribuer: async (event) => {
    const langue = langueRequete(event);
    const t = traductionsPerimetre(langue);
    const session = requireRole(event, ["admin"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const userId = texte(donnees, "userId");
    const logementId = texte(donnees, "logementId");
    const niveau = texte(donnees, "niveau") || "gestion";

    if (!niveauAccesValide(niveau)) {
      return fail(400, { message: t.erreurNiveau });
    }
    const cibles = await ciblesDuTenant(tenantId, { userId, logementId });
    if (!cibles.compteOk) return fail(404, { message: t.erreurCompte });
    if (!cibles.logementOk) {
      return fail(404, { message: t.erreurLogement });
    }

    try {
      await new DrizzlePerimetreRepository().attribuerLogement(
        tenantId,
        userId,
        logementId,
        niveau,
      );
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "perimetre.attribuer",
          cible: logementId,
          ref: userId,
          payload: { niveau },
        }),
      );
    } catch (error) {
      if (isRedirect(error)) throw error;
      logErreur("perimetre.attribuer", error, { tenantId, userId, logementId });
      return fail(500, { message: t.erreurInattendue });
    }
    redirect(303, "/hote/perimetre?ok=droit");
  },

  retirer: async (event) => {
    const langue = langueRequete(event);
    const t = traductionsPerimetre(langue);
    const session = requireRole(event, ["admin"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const userId = texte(donnees, "userId");
    const logementId = texte(donnees, "logementId");

    // Deux étapes (FR-039) : retirer un droit coupe l'accès à un logement.
    exigerConfirmation(donnees, {
      action: "retirer",
      retour: "/hote/perimetre",
      cible: `${userId}:${logementId}`,
    });

    try {
      await new DrizzlePerimetreRepository().retirerAttribution(
        tenantId,
        userId,
        logementId,
      );
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "perimetre.retirer",
          cible: logementId,
          ref: userId,
          payload: {},
        }),
      );
    } catch (error) {
      if (isRedirect(error)) throw error;
      logErreur("perimetre.retirer", error, { tenantId, userId, logementId });
      return fail(500, { message: t.erreurInattendue });
    }
    redirect(303, "/hote/perimetre?ok=retrait");
  },

  creerGroupe: async (event) => {
    const langue = langueRequete(event);
    const t = traductionsPerimetre(langue);
    const session = requireRole(event, ["admin"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const nom = texte(donnees, "nom").slice(0, 80);
    const description = texte(donnees, "description").slice(0, 300) || null;

    if (nom.length < 2) {
      return fail(400, { message: t.erreurNomGroupe });
    }

    try {
      await new DrizzlePerimetreRepository().creerGroupe(tenantId, {
        nom,
        description,
        actif: true,
      });
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "perimetre.groupe.creer",
          ref: nom,
          payload: { description },
        }),
      );
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (
        typeof error === "object" &&
        error !== null &&
        (error as { code?: string }).code === "23505"
      ) {
        return fail(400, { message: t.erreurGroupe });
      }
      logErreur("perimetre.groupe.creer", error, { tenantId, nom });
      return fail(500, { message: t.erreurInattendue });
    }
    redirect(303, "/hote/perimetre?ok=groupe");
  },

  modifierGroupe: async (event) => {
    const langue = langueRequete(event);
    const t = traductionsPerimetre(langue);
    const session = requireRole(event, ["admin"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const groupeId = texte(donnees, "groupeId");
    const nom = texte(donnees, "nom").slice(0, 80);
    const description = texte(donnees, "description").slice(0, 300) || null;
    const actif = texte(donnees, "actif") === "oui";

    if (nom.length < 2) {
      return fail(400, { message: t.erreurNomGroupe });
    }

    try {
      const modifie = await new DrizzlePerimetreRepository().modifierGroupe(
        tenantId,
        groupeId,
        { nom, description, actif },
      );
      if (!modifie) return fail(404, { message: t.erreurGroupeIntrouvable });
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "perimetre.groupe.modifier",
          cible: groupeId,
          ref: nom,
          payload: { actif, description },
        }),
      );
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (
        typeof error === "object" &&
        error !== null &&
        (error as { code?: string }).code === "23505"
      ) {
        return fail(400, { message: t.erreurGroupe });
      }
      logErreur("perimetre.groupe.modifier", error, { tenantId, groupeId });
      return fail(500, { message: t.erreurInattendue });
    }
    redirect(303, "/hote/perimetre?ok=groupe");
  },

  supprimerGroupe: async (event) => {
    const langue = langueRequete(event);
    const t = traductionsPerimetre(langue);
    const session = requireRole(event, ["admin"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const groupeId = texte(donnees, "groupeId");

    // Deux étapes : supprimer un groupe retire tous ses droits d'un coup.
    exigerConfirmation(donnees, {
      action: "supprimerGroupe",
      retour: "/hote/perimetre",
      cible: groupeId,
    });

    try {
      await new DrizzlePerimetreRepository().supprimerGroupe(tenantId, groupeId);
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "perimetre.groupe.supprimer",
          cible: groupeId,
          payload: {},
        }),
      );
    } catch (error) {
      if (isRedirect(error)) throw error;
      logErreur("perimetre.groupe.supprimer", error, { tenantId, groupeId });
      return fail(500, { message: t.erreurInattendue });
    }
    redirect(303, "/hote/perimetre?ok=groupeSupprime");
  },

  membre: async (event) => {
    const langue = langueRequete(event);
    const t = traductionsPerimetre(langue);
    const session = requireRole(event, ["admin"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const groupeId = texte(donnees, "groupeId");
    const userId = texte(donnees, "userId");
    const ajouter = texte(donnees, "ajouter") === "oui";

    if (!ajouter) {
      // Retirer un membre lui retire les droits de ce groupe : deux étapes.
      exigerConfirmation(donnees, {
        action: "membre",
        jeton: "membre",
        retour: "/hote/perimetre",
        cible: `${groupeId}:${userId}`,
      });
    } else {
      if (!(await groupeDuTenant(tenantId, groupeId))) {
        return fail(404, { message: t.erreurGroupeIntrouvable });
      }
      if (!(await ciblesDuTenant(tenantId, { userId })).compteOk) {
        return fail(404, { message: t.erreurCompte });
      }
    }

    try {
      const repo = new DrizzlePerimetreRepository();
      if (ajouter) {
        await repo.ajouterMembre(tenantId, groupeId, userId);
      } else {
        await repo.retirerMembre(tenantId, groupeId, userId);
      }
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: ajouter
            ? "perimetre.groupe.membre.ajouter"
            : "perimetre.groupe.membre.retirer",
          cible: groupeId,
          ref: userId,
          payload: {},
        }),
      );
    } catch (error) {
      if (isRedirect(error)) throw error;
      logErreur("perimetre.groupe.membre", error, { tenantId, groupeId, userId });
      return fail(500, { message: t.erreurInattendue });
    }
    redirect(303, "/hote/perimetre?ok=groupe");
  },

  droitGroupe: async (event) => {
    const langue = langueRequete(event);
    const t = traductionsPerimetre(langue);
    const session = requireRole(event, ["admin"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const groupeId = texte(donnees, "groupeId");
    const logementId = texte(donnees, "logementId");
    const niveau = texte(donnees, "niveau") || "gestion";
    const ajouter = texte(donnees, "ajouter") === "oui";

    if (!niveauAccesValide(niveau)) {
      return fail(400, { message: t.erreurNiveau });
    }

    if (!ajouter) {
      // Retirer un logement d'un groupe retire les droits de ses membres.
      exigerConfirmation(donnees, {
        action: "droitGroupe",
        jeton: "droitGroupe",
        retour: "/hote/perimetre",
        cible: `${groupeId}:${logementId}`,
      });
    } else {
      if (!(await groupeDuTenant(tenantId, groupeId))) {
        return fail(404, { message: t.erreurGroupeIntrouvable });
      }
      if (!(await ciblesDuTenant(tenantId, { logementId })).logementOk) {
        return fail(404, { message: t.erreurLogement });
      }
    }

    try {
      const repo = new DrizzlePerimetreRepository();
      if (ajouter) {
        await repo.affecterLogementAuGroupe(
          tenantId,
          groupeId,
          logementId,
          niveau,
        );
      } else {
        await repo.retirerLogementDuGroupe(tenantId, groupeId, logementId);
      }
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: ajouter
            ? "perimetre.groupe.logement.ajouter"
            : "perimetre.groupe.logement.retirer",
          cible: logementId,
          ref: groupeId,
          payload: { niveau },
        }),
      );
    } catch (error) {
      if (isRedirect(error)) throw error;
      logErreur("perimetre.groupe.logement", error, {
        tenantId,
        groupeId,
        logementId,
      });
      return fail(500, { message: t.erreurInattendue });
    }
    redirect(303, "/hote/perimetre?ok=groupe");
  },
} satisfies Actions;
