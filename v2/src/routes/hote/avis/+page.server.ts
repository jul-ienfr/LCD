import { isRedirect, redirect } from "@sveltejs/kit";
import { exigerGestionLogement, filtrerParPerimetre } from "@/domain/perimetre";
import { moyenneAvis } from "@/domain/avis";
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

function texte(donnees: FormData, nom: string): string {
  return String(donnees.get(nom) ?? "").trim();
}

export const load: PageServerLoad = async (event) => {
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

  return {
    langue: langueRequete(event),
    avis: avis.map((entree) => ({
      id: entree.id,
      nom: entree.nom,
      logement: noms.get(entree.logementId) ?? "Logement",
      note: entree.note,
      commentaire: entree.commentaire,
      statut: entree.statut,
      date: new Intl.DateTimeFormat("fr-FR", {
        dateStyle: "medium",
      }).format(entree.createdAt),
    })),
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
} satisfies Actions;
