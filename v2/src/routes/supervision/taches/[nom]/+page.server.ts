/**
 * FR-001 (spec 006) — journal d'exécution d'une tâche planifiée.
 *
 * Le journal d'exécution était écrit mais jamais relu : cette page rend
 * consultable, sans SSH, l'historique d'une tâche (début, fin, statut,
 * compteurs, erreur), y compris pour les tâches déclenchées hors HTTP
 * (`sauvegarde`, `restauration-controle`), qui journalisent par
 * `/api/cron/journaliser-tache`.
 */
import { langueRequete } from "@/lib/server/langue";
import { traductionsNavigation } from "@/lib/i18n-nav";
import { traductionsTache } from "@/lib/i18n-staff";
import { error } from "@sveltejs/kit";
import { historiqueTache, santeDesTaches } from "@/lib/server/journal-execution";
import { tacheParNom } from "@/lib/server/registre-taches";
import { requireSuperAdmin } from "@/lib/server/session";
import { logErreur } from "@/lib/logger";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async (event) => {
  const langue = langueRequete(event);
  const t = traductionsTache(langue);
  requireSuperAdmin(event);
  const tache = tacheParNom(event.params.nom);
  if (!tache) error(404, t.tacheInconnue);

  let executions: Awaited<ReturnType<typeof historiqueTache>> = [];
  let indisponible = false;
  try {
    executions = await historiqueTache(tache.nom, 50);
  } catch (erreur) {
    logErreur("supervision.tache.historique", erreur, { tache: tache.nom });
    indisponible = true;
  }

  const sante = (await santeDesTaches().catch(() => [])).find(
    (ligne) => ligne.nom === tache.nom,
  );

  return {
    langue,
    tNav: traductionsNavigation(langue),
    t,
    tache: {
      nom: tache.nom,
      libelle: tache.libelle,
      cadenceMinutes: tache.cadenceMinutes,
      runbook: tache.runbook,
      critique: tache.critique,
      route: tache.route,
    },
    sante: sante
      ? {
          etat: sante.sante.etat,
          ageMinutes: sante.sante.ageMinutes,
          seuilMinutes: sante.sante.seuilMinutes,
        }
      : null,
    executions: executions.map((execution) => ({
      id: execution.id,
      declencheur: execution.declencheur,
      debut: execution.debut.toISOString(),
      fin: execution.fin?.toISOString() ?? null,
      statut: execution.statut,
      compteurs: execution.compteurs,
      compteursTexte:
        Object.keys(execution.compteurs ?? {}).length > 0
          ? JSON.stringify(execution.compteurs)
          : null,
      erreur: execution.erreur,
      // FR-021 : la requête qui a déclenché l'exécution, pour relier la tâche
      // aux lignes de journal correspondantes.
      requestId: execution.requestId,
    })),
    indisponible,
  };
};
