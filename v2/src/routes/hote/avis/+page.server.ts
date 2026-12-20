import { isRedirect, redirect } from "@sveltejs/kit";
import { ErreurMetier } from "@/domain/erreurs";
import { exigerGestionLogement, filtrerParPerimetre } from "@/domain/perimetre";
import {
  LIBELLES_SOURCE_AVIS,
  SOURCES_AVIS,
  moyenneAvis,
  moyenneParSource,
  validerReponseAvis,
} from "@/domain/avis";
import { ImporterAvis } from "@/application/use-cases/importer-avis";
import { withTenant } from "@/infrastructure/db/client";
import { DrizzleAvisRepository } from "@/infrastructure/db/repositories/avis-repository";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { auditLogs } from "@/infrastructure/db/schema";
import { logErreur } from "@/lib/logger";
import { echecSaisie } from "@/lib/server/saisie";
import { perimetreDeSession } from "@/lib/server/perimetre";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import type { Actions, PageServerLoad } from "./$types";
import { langueRequete } from "@/lib/server/langue";
import { traductionsVoyageurs } from "@/lib/i18n-voyageurs";
import { formaterDate } from "@/lib/i18n/formater";

function texte(donnees: FormData, nom: string): string {
  return String(donnees.get(nom) ?? "").trim();
}

export const load: PageServerLoad = async (event) => {
  const langue = langueRequete(event);
  const t = traductionsVoyageurs(langueRequete(event));
  const session = requireRole(event, ["admin", "hote"]);
  const tenantId = tenantIdDeSession(session);

  const avisBruts = await new DrizzleAvisRepository().listerParTenant(tenantId);
  const logements = filtrerParPerimetre(
    await perimetreDeSession(session, tenantId),
    await new DrizzleLogementRepository().listerParTenant(tenantId),
  );
  // Un avis appartient à un logement : un compte restreint ne lit que les
  // avis de son parc, jamais ceux du voisin.
  const ids = new Set(logements.map((logement) => logement.id));
  const avis = avisBruts.filter((entree) => ids.has(entree.logementId));
  const noms = new Map(logements.map((logement) => [logement.id, logement.nom]));
  const publies = avis.filter((entree) => entree.statut === "publie");

  return { t,
    langue: langueRequete(event),
    avis: avis.map((entree) => ({
      id: entree.id,
      nom: entree.nom,
      logement: noms.get(entree.logementId) ?? t.logement,
      note: entree.note,
      commentaire: entree.commentaire,
      source: entree.source ?? "direct",
      sourceLibelle:
        LIBELLES_SOURCE_AVIS[entree.source ?? "direct"] ?? "Direct",
      reponse: entree.reponse ?? null,
      statut: entree.statut,
      date: entree.dateExterne
        ? entree.dateExterne
        : formaterDate(entree.createdAt, langue),
    })),
    parSource: moyenneParSource(publies).map((entree) => ({
      source: entree.source,
      libelle: LIBELLES_SOURCE_AVIS[entree.source],
      moyenne: entree.moyenne,
      nombre: entree.nombre,
    })),
    sources: SOURCES_AVIS.filter((source) => source !== "direct").map(
      (source) => ({ code: source, libelle: LIBELLES_SOURCE_AVIS[source] }),
    ),
    logements: logements
      .filter((logement) => logement.statut !== "archive")
      .map((logement) => ({ id: logement.id, nom: logement.nom })),
    total: avis.length,
    publies: publies.length,
    moyenne: moyenneAvis(publies.map((entree) => entree.note)),
    ok: event.url.searchParams.get("ok"),
    erreur: event.url.searchParams.get("erreur"),
  };
};

export const actions = {
  moderer: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const id = texte(donnees, "id");
    const statut = texte(donnees, "statut");

    if (statut !== "publie" && statut !== "masque") {
      return echecSaisie(donnees, "statut");
    }

    try {
      // Modérer est une écriture : lire d'abord l'avis pour connaître son
      // logement, puis refuser hors périmètre AVANT de changer le statut.
      const existant = (
        await new DrizzleAvisRepository().listerParTenant(tenantId)
      ).find((entree) => entree.id === id);
      if (!existant) return echecSaisie(donnees, "introuvable");
      exigerGestionLogement(
        await perimetreDeSession(session, tenantId),
        existant.logementId,
      );
      const avis = await new DrizzleAvisRepository().changerStatut(
        tenantId,
        id,
        statut,
      );
      if (!avis) return echecSaisie(donnees, "introuvable");

      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.id,
          action: "avis.moderation",
          cible: avis.id,
          ref: `avis-mod-${crypto.randomUUID()}`,
          payload: { statut },
        }),
      );
    } catch (error) {
      if (isRedirect(error)) throw error;
      logErreur("avis.moderer", error, { tenantId, cible: id });
      return echecSaisie(donnees, "inattendu", { statut: 500 });
    }

    redirect(303, "/hote/avis?ok=1");
  },

  importer: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const logementId = texte(donnees, "logementId");
    try {
      exigerGestionLogement(
        await perimetreDeSession(session, tenantId),
        logementId,
      );
      const resultat = await new ImporterAvis(
        new DrizzleAvisRepository(),
      ).executer({
        tenantId,
        logementId,
        source: texte(donnees, "source"),
        externalId: texte(donnees, "externalId"),
        nom: texte(donnees, "nom"),
        note: Number(texte(donnees, "note")),
        commentaire: texte(donnees, "commentaire"),
        dateExterne: texte(donnees, "dateExterne") || null,
      });
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "avis.importer",
          cible: resultat.avis.id,
          ref: resultat.avis.externalId,
          payload: {
            source: resultat.avis.source,
            dejaImporte: resultat.dejaImporte,
          },
        }),
      );
      redirect(
        303,
        `/hote/avis?ok=${resultat.dejaImporte ? "deja" : "importe"}`,
      );
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (error instanceof ErreurMetier) {
        return echecSaisie(
          donnees,
          error.code === "LOGEMENT_HORS_PERIMETRE" ? "introuvable" : "saisie",
        );
      }
      logErreur("avis.importer", error, { tenantId, logementId });
      return echecSaisie(donnees, "inattendu", { statut: 500 });
    }
  },

  repondre: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const id = texte(donnees, "id");
    try {
      const reponse = validerReponseAvis(texte(donnees, "reponse"));
      const avis = await new DrizzleAvisRepository().repondre(
        tenantId,
        id,
        reponse,
      );
      if (!avis) return echecSaisie(donnees, "introuvable", { statut: 404 });
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "avis.reponse",
          cible: avis.id,
          ref: `avis-rep-${crypto.randomUUID()}`,
          payload: { longueur: reponse.length },
        }),
      );
      redirect(303, "/hote/avis?ok=repondu");
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (error instanceof ErreurMetier) {
        return echecSaisie(
          donnees,
          error.code === "LOGEMENT_HORS_PERIMETRE" ? "introuvable" : "saisie",
        );
      }
      logErreur("avis.repondre", error, { tenantId, id });
      return echecSaisie(donnees, "inattendu", { statut: 500 });
    }
  },
} satisfies Actions;
