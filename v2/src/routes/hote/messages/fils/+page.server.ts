import { redirect } from "@sveltejs/kit";
import { ErreurMetier } from "@/domain/erreurs";
import { appliquerOptout, reponseEnRetard, statutFilValide, type StatutFil } from "@/domain/fil-voyageur";
import { withTenant } from "@/infrastructure/db/client";
import { DrizzleFilsVoyageurRepository } from "@/infrastructure/db/repositories/fils-voyageur-repository";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { auditLogs } from "@/infrastructure/db/schema";
import { traductionsFils } from "@/lib/i18n-fils";
import { exigerGestionLogement, exigerPorteeTenant, filtrerParPerimetre } from "@/domain/perimetre";
import { logErreur } from "@/lib/logger";
import { perimetreDeSession } from "@/lib/server/perimetre";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import { echecSaisie } from "@/lib/server/saisie";
import type { Actions, PageServerLoad } from "./$types";
import { langueRequete } from "@/lib/server/langue";
import { messageFils } from "@/lib/i18n-fils";

function texte(donnees: FormData, nom: string): string {
  return String(donnees.get(nom) ?? "").trim();
}

const OK: Record<string, string> = {
  statut: "statutMisAJour",
  optout: "optoutFait",
};

/**
 * Un fil sans logement est commun à l'espace : seul un compte qui gère tout
 * le parc peut le modifier. Un fil rattaché exige la gestion de son logement.
 */
function exigerPerimetreFil(
  perimetre: import("@/domain/perimetre").PerimetreLogements,
  logementId: string | null,
): void {
  if (logementId) {
    exigerGestionLogement(perimetre, logementId);
  } else {
    exigerPorteeTenant(perimetre);
  }
}

export const load: PageServerLoad = async (event) => {
  const session = requireRole(event, ["admin", "hote", "operateur"]);
  const tenantId = tenantIdDeSession(session);
  const langue = langueRequete(event);
  const t = traductionsFils(langue);

  const statutParam = event.url.searchParams.get("statut") ?? "";
  const logementId = event.url.searchParams.get("logement") ?? "";
  const recherche = event.url.searchParams.get("recherche") ?? "";
  const assigne = event.url.searchParams.get("assigne") ?? "";

  const depot = new DrizzleFilsVoyageurRepository();
  const perimetre = await perimetreDeSession(session, tenantId);
  const [fils, logements] = await Promise.all([
    depot.listerParTenant(tenantId, {
      ...(statutFilValide(statutParam) ? { statut: statutParam as StatutFil } : {}),
      ...(logementId ? { logementId } : {}),
      ...(recherche ? { recherche } : {}),
      ...(assigne === "aucun" ? { assigneA: null } : {}),
    }),
    filtrerParPerimetre(
      perimetre,
      await new DrizzleLogementRepository().listerParTenant(tenantId),
    ),
  ]);

  const ids = new Set(logements.map((l) => l.id));
  // Un fil sans logement (contact WhatsApp inconnu) reste visible pour les
  // comptes qui gèrent tout le parc ; un compte restreint ne voit que ses
  // logements.
  const filsVisibles = fils.filter((fil) =>
    fil.logementId === null ? perimetre.toutLeTenant : ids.has(fil.logementId),
  );
  const nomsLogements = new Map(logements.map((l) => [l.id, l.nom]));
  // FR-027 : résumé agrégé en une requête au lieu d'un `listerMessages` par fil.
  const resumes = await depot.resumerMessagesParFils(
    tenantId,
    filsVisibles.map((fil) => fil.id),
  );
  const lignes = [];
  for (const fil of filsVisibles) {
    const resume = resumes.get(fil.id);
    const dernier = resume?.dernier ?? null;
    lignes.push({
      id: fil.id,
      voyageurNom: fil.voyageurNom,
      voyageurEmail: fil.voyageurEmail,
      voyageurTelephone: fil.voyageurTelephone,
      statut: fil.statut,
      assigneA: fil.assigneA,
      logement: fil.logementId ? (nomsLogements.get(fil.logementId) ?? null) : null,
      nombreMessages: resume?.total ?? 0,
      nonLus: resume?.nonLus ?? 0,
      brouillons: resume?.brouillons ?? 0,
      dernierContenu: dernier?.contenu ?? null,
      dernierCanal: dernier?.canal ?? null,
      dernierDate: dernier?.createdAt ?? fil.dernierMessageAt,
      enRetard: reponseEnRetard(
        dernier ? { sens: dernier.sens, createdAt: dernier.createdAt } : null,
        fil.statut,
      ),
    });
  }

  return {
    t,
    langue,
    lignes,
    logements: logements.map((logement) => ({ id: logement.id, nom: logement.nom })),
    filtres: { statut: statutParam, logement: logementId, recherche, assigne },
    ok: OK[event.url.searchParams.get("ok") ?? ""] ?? null,
    okMessage: (() => { const code = OK[event.url.searchParams.get("ok") ?? ""]; return code ? messageFils(t, code) : null; })(),
    erreur: event.url.searchParams.get("erreur") ?? null,
  };
};

export const actions: Actions = {
  assigner: async (event) => {
    const session = requireRole(event, ["admin", "hote", "operateur"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const filId = texte(donnees, "filId");
    const assigneA = texte(donnees, "assigneA");
    try {
      // Modifier un fil est une écriture : le logement du fil doit être dans
      // le périmètre (ou le fil commun à un compte qui gère tout le parc).
      const depotFils = new DrizzleFilsVoyageurRepository();
      const existant = await depotFils.trouverParId(tenantId, filId);
      if (!existant) {
        return echecSaisie(donnees, "Fil introuvable.");
      }
      exigerPerimetreFil(await perimetreDeSession(session, tenantId), existant.logementId);
      const fil = await depotFils.mettreAJour(
        tenantId,
        filId,
        { assigneA: assigneA || null },
      );
      if (!fil) throw new ErreurMetier("MESSAGE_INVALIDE", "Fil introuvable.");
      await withTenant(tenantId, async (tx) => {
        await tx.insert(auditLogs).values({
          tenantId,
          qui: session.user?.email ?? "inconnu",
          action: "fil.assigner",
          cible: filId,
          payload: { assigneA: assigneA || null },
        });
      });
    } catch (erreur) {
      if (erreur instanceof ErreurMetier) {
        logErreur("fils.assigner", erreur, { filId });
        return echecSaisie(donnees, erreur.message);
      }
      throw erreur;
    }
    redirect(303, "/hote/messages/fils?ok=statut");
  },

  statut: async (event) => {
    const session = requireRole(event, ["admin", "hote", "operateur"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const filId = texte(donnees, "filId");
    const statut = texte(donnees, "statut");
    if (!statutFilValide(statut)) {
      return echecSaisie(donnees, "Statut inconnu.");
    }
    const depotFils = new DrizzleFilsVoyageurRepository();
    const existant = await depotFils.trouverParId(tenantId, filId);
    if (!existant) {
      return echecSaisie(donnees, "Fil introuvable.");
    }
    exigerPerimetreFil(await perimetreDeSession(session, tenantId), existant.logementId);
    const fil = await depotFils.mettreAJour(tenantId, filId, {
      statut: statut as StatutFil,
    });
    if (!fil) {
      return echecSaisie(donnees, "Fil introuvable.");
    }
    await withTenant(tenantId, async (tx) => {
      await tx.insert(auditLogs).values({
        tenantId,
        qui: session.user?.email ?? "inconnu",
        action: "fil.statut",
        cible: filId,
        payload: { statut },
      });
    });
    redirect(303, "/hote/messages/fils?ok=statut");
  },

  optout: async (event) => {
    const session = requireRole(event, ["admin", "hote", "operateur"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const filId = texte(donnees, "filId");
    const canal = texte(donnees, "canal") === "whatsapp" ? "whatsapp" : "sms";
    const depot = new DrizzleFilsVoyageurRepository();
    const fil = await depot.trouverParId(tenantId, filId);
    if (!fil) {
      return echecSaisie(donnees, "Fil introuvable.");
    }
    exigerPerimetreFil(await perimetreDeSession(session, tenantId), fil.logementId);
    await depot.mettreAJour(tenantId, filId, {
      consentements: appliquerOptout(fil.consentements, canal),
    });
    await withTenant(tenantId, async (tx) => {
      await tx.insert(auditLogs).values({
        tenantId,
        qui: session.user?.email ?? "inconnu",
        action: "fil.optout",
        cible: filId,
        payload: { canal },
      });
    });
    redirect(303, "/hote/messages/fils?ok=optout");
  },
};
