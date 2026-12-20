/**
 * T609 — Écran staff de modération des avis voyageur.
 *
 * HTML-first : formulaires natifs, aucun JS obligatoire. Le staff publie un
 * avis reçu (sans note minimale : un avis négatif n'est jamais caché),
 * masque un contenu abusif avec un motif circonstancié, ou répond
 * publiquement. Chaque décision est auditée.
 */
import { isRedirect, redirect } from "@sveltejs/kit";
import { ModererAvisVoyageur } from "@/application/use-cases/gerer-avis-voyageur";
import type { StatutAvis } from "@/domain/avis-voyageur";
import { ErreurMetier } from "@/domain/erreurs";
import { withTenant } from "@/infrastructure/db/client";
import { DrizzleAvisVoyageurRepository } from "@/infrastructure/db/repositories/avis-voyageur-repository";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { auditLogs } from "@/infrastructure/db/schema";
import { exigerGestionLogement, filtrerParPerimetre } from "@/domain/perimetre";
import { logErreur } from "@/lib/logger";
import { echecSaisie } from "@/lib/server/saisie";
import { perimetreDeSession } from "@/lib/server/perimetre";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import type { Actions, PageServerLoad } from "./$types";
import { langueRequete } from "@/lib/server/langue";
import { traductionsAvisVoyageur } from "@/lib/i18n-avis-voyageur";

function texte(donnees: FormData, nom: string): string {
  return String(donnees.get(nom) ?? "").trim();
}

const STATUTS_FILTRE: StatutAvis[] = ["invite", "recu", "publie", "masque"];

export const load: PageServerLoad = async (event) => {
  const langue = langueRequete(event);
  const t = traductionsAvisVoyageur(langue);
  const session = requireRole(event, ["admin", "hote"]);
  const tenantId = tenantIdDeSession(session);
  const filtre = event.url.searchParams.get("statut") ?? "";
  const statut = STATUTS_FILTRE.find((valeur) => valeur === filtre);

  const [avis, logements] = await Promise.all([
    new DrizzleAvisVoyageurRepository().lister(
      tenantId,
      statut ? { statut } : undefined,
    ),
    filtrerParPerimetre(
      await perimetreDeSession(session, tenantId),
      await new DrizzleLogementRepository().listerParTenant(tenantId),
    ),
  ]);
  const ids = new Set(logements.map((logement) => logement.id));
  const avisVisibles = avis.filter((entree) => ids.has(entree.logementId));
  const noms = new Map(logements.map((logement) => [logement.id, logement.nom]));

  return {
    langue,
    t,
    statut: statut ?? ("" as const),
    statuts: STATUTS_FILTRE,
    libellesStatut: t.statuts,
    avis: avisVisibles.map((entree) => ({
      id: entree.id,
      ref: entree.ref,
      logement: noms.get(entree.logementId) ?? t.logementInconnu,
      note: entree.note,
      commentaire: entree.commentaire,
      statut: entree.statut,
      inviteLe: entree.inviteLe.slice(0, 16).replace("T", " "),
      recuLe: entree.recuLe?.slice(0, 16).replace("T", " ") ?? null,
      publieLe: entree.publieLe?.slice(0, 16).replace("T", " ") ?? null,
      reponseHote: entree.reponseHote,
    })),
    erreur: event.url.searchParams.get("erreur"),
    ok: event.url.searchParams.get("ok"),
  };
};

export const actions: Actions = {
  moderer: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const id = texte(donnees, "id");
    const action = texte(donnees, "action");
    const motif = texte(donnees, "motif") || undefined;
    const reponse = texte(donnees, "reponse") || undefined;

    if (
      action !== "publier" &&
      action !== "masquer" &&
      action !== "repondre"
    ) {
      return echecSaisie(donnees, "action");
    }

    try {
      // Modérer est une écriture : relire l'avis pour connaître son logement
      // et refuser hors périmètre avant toute mutation.
      const depot = new DrizzleAvisVoyageurRepository();
      const existant = await depot.trouverParId(tenantId, id);
      if (!existant) return echecSaisie(donnees, "introuvable");
      exigerGestionLogement(
        await perimetreDeSession(session, tenantId),
        existant.logementId ?? "",
      );
      const avis = await new ModererAvisVoyageur(
        depot,
      ).executer({
        tenantId,
        avisId: id,
        action,
        motif,
        reponse,
      });

      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "avis.moderation",
          cible: avis.id,
          ref: avis.ref,
          payload: {
            action,
            statut: avis.statut,
            ...(motif ? { motif } : {}),
            ...(reponse ? { reponse } : {}),
          },
        }),
      );

      redirect(
        303,
        `/hote/avis-voyageur?ok=${encodeURIComponent(action)}`,
      );
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (error instanceof ErreurMetier) {
        return echecSaisie(
          donnees,
          error.code === "LOGEMENT_HORS_PERIMETRE" ? "introuvable" : "saisie",
        );
      }
      logErreur("avis-voyageur.moderer", error, { tenantId, id, action });
      return echecSaisie(donnees, "avis", { statut: 500 });
    }
  },
};
