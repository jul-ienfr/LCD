/**
 * Câblage serveur de l'escalade messagerie (spec 006, FR-050).
 *
 * - Délai de première réponse : tout fil non clos dont le dernier message est
 *   entrant et date de plus de N minutes ouvre une alerte.
 * - Mot-clé d'urgence : tout message entrant contenant un mot-clé d'urgence
 *   ouvre une alerte critique.
 *
 * Les alertes sont persistées dans `alertes_exploitation` via `ouvrirAlerte`
 * (idempotent par clé) et résolues via `resoudreAlerte` quand la condition
 * disparaît. La notification suit le canal configuré (email, FR-012).
 */

import { and, desc, eq, gt, ne, sql } from "drizzle-orm";
import { db, dbAdmin } from "@/infrastructure/db/client";
import { alertesExploitation, filsVoyageur, logements, messagesVoyageur } from "@/infrastructure/db/schema";
import {
  alerteMotCleUrgence,
  alertePremiereReponse,
  REGLES_ESCALADE_DEFAUT,
  type ReglesEscaladeMessagerie,
} from "@/domain/escalade-messagerie";
import {
  notifierAlerte,
  ouvrirAlerte,
  resoudreAlerte,
} from "@/lib/server/alertes-exploitation";
import { logErreur, logInfo } from "@/lib/logger";

export interface ResultatEscaladeMessagerie {
  filsEvalues: number;
  messagesEvalues: number;
  alertesOuvertes: number;
  alertesResolues: number;
  notifications: number;
}

const SOURCE = "escalade_messagerie";
const PREFIX_REPONSE = "escalade:reponse:";

type Dbo = typeof db;

function clientLecture(): Dbo {
  // Les fils/messages sont sous RLS tenant. Le cron tourne hors contexte
  // tenant : on utilise le client admin (rôle migration, BYPASSRLS) comme
  // pour les autres crons plateforme. Fallback sur db si absent (dev).
  return (dbAdmin ?? db) as Dbo;
}

function cleReponse(tenantId: string, filId: string): string {
  return `escalade:reponse:${tenantId}:${filId}`;
}

async function resoudreAlertesReponseObsoletes(
  clesActives: Set<string>,
): Promise<number> {
  const dbo = clientLecture();
  const ouvertes = await dbo
    .select({ cle: alertesExploitation.cle })
    .from(alertesExploitation)
    .where(
      and(
        eq(alertesExploitation.source, SOURCE),
        eq(alertesExploitation.statut, "ouverte"),
        sql`${alertesExploitation.cle} like ${PREFIX_REPONSE + "%"}`,
      ),
    );

  let resolues = 0;
  for (const ligne of ouvertes) {
    if (clesActives.has(ligne.cle)) continue;
    if (await resoudreAlerte(ligne.cle)) resolues += 1;
  }
  return resolues;
}

export async function verifierEscaladeMessagerie(
  maintenant: Date = new Date(),
  regles: ReglesEscaladeMessagerie = REGLES_ESCALADE_DEFAUT,
): Promise<ResultatEscaladeMessagerie> {
  const dbo = clientLecture();

  let alertesOuvertes = 0;
  let notifications = 0;
  const clesReponseActives = new Set<string>();

  // --- 1. Délai de première réponse -------------------------------------
  const filsCandidats = await dbo
    .select({
      id: filsVoyageur.id,
      tenantId: filsVoyageur.tenantId,
      dernierMessageAt: filsVoyageur.dernierMessageAt,
      createdAt: filsVoyageur.createdAt,
      logementNom: logements.nom,
    })
    .from(filsVoyageur)
    .leftJoin(logements, eq(logements.id, filsVoyageur.logementId))
    .where(ne(filsVoyageur.statut, "clos"));

  let filsEvalues = 0;

  for (const fil of filsCandidats) {
    const [dernier] = await dbo
      .select({
        sens: messagesVoyageur.sens,
        createdAt: messagesVoyageur.createdAt,
      })
      .from(messagesVoyageur)
      .where(
        and(
          eq(messagesVoyageur.tenantId, fil.tenantId),
          eq(messagesVoyageur.filId, fil.id),
        ),
      )
      .orderBy(desc(messagesVoyageur.createdAt))
      .limit(1);

    if (!dernier || dernier.sens !== "entrant") continue;

    filsEvalues += 1;

    const alerte = alertePremiereReponse(
      {
        id: fil.id,
        tenantId: fil.tenantId,
        dernierMessageAt: dernier.createdAt ?? fil.dernierMessageAt,
        createdAt: fil.createdAt,
        logementNom: fil.logementNom,
        voyageurNom: null,
        sujet: null,
      },
      regles,
      maintenant,
    );

    const cle = cleReponse(fil.tenantId, fil.id);
    if (!alerte) continue;

    clesReponseActives.add(cle);
    try {
      const ligne = await ouvrirAlerte(alerte);
      if (ligne) {
        alertesOuvertes += 1;
        const notif = await notifierAlerte(ligne);
        if (notif.envoye) notifications += 1;
      }
    } catch (erreur) {
      logErreur("escalade_messagerie.reponse", erreur, {
        filId: fil.id,
        tenantId: fil.tenantId,
      });
    }
  }

  const alertesReponseResolues =
    await resoudreAlertesReponseObsoletes(clesReponseActives);

  // --- 2. Mots-clés d'urgence --------------------------------------------
  const depuis = new Date(maintenant.getTime() - 7 * 24 * 60 * 60 * 1000);
  const entrantsRecents = await dbo
    .select({
      id: messagesVoyageur.id,
      filId: messagesVoyageur.filId,
      tenantId: messagesVoyageur.tenantId,
      contenu: messagesVoyageur.contenu,
      createdAt: messagesVoyageur.createdAt,
    })
    .from(messagesVoyageur)
    .where(
      and(
        eq(messagesVoyageur.sens, "entrant"),
        gt(messagesVoyageur.createdAt, depuis),
      ),
    );

  let messagesEvalues = 0;
  for (const msg of entrantsRecents) {
    messagesEvalues += 1;
    if (!msg.filId) continue;
    const alerte = alerteMotCleUrgence(
      { ...msg, filId: msg.filId },
      regles,
    );
    if (!alerte) continue;
    try {
      const ligne = await ouvrirAlerte(alerte);
      if (ligne) {
        alertesOuvertes += 1;
        const notif = await notifierAlerte(ligne);
        if (notif.envoye) notifications += 1;
      }
    } catch (erreur) {
      logErreur("escalade_messagerie.urgence", erreur, {
        messageId: msg.id,
        filId: msg.filId,
        tenantId: msg.tenantId,
      });
    }
  }

  const resultat: ResultatEscaladeMessagerie = {
    filsEvalues,
    messagesEvalues,
    alertesOuvertes,
    alertesResolues: alertesReponseResolues,
    notifications,
  };

  if (alertesOuvertes > 0 || alertesReponseResolues > 0) {
    logInfo("escalade_messagerie.termine", { ...resultat });
  }

  return resultat;
}
