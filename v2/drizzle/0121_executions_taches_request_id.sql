-- Spec 006, FR-021 — l'identifiant de requête suit la tâche jusqu'au journal.
--
-- Un déclencheur HTTP (cron, script externe, bouton super-admin) porte un
-- `x-request-id` ; la ligne d'exécution le conserve pour qu'on puisse relier
-- une tâche lente ou en échec aux lignes de journal de la requête qui l'a
-- lancée. Colonne nullable : les exécutions du planificateur in-process n'ont
-- pas de requête d'origine.
ALTER TABLE "executions_taches"
  ADD COLUMN IF NOT EXISTS "request_id" text;--> statement-breakpoint

COMMENT ON COLUMN "executions_taches"."request_id" IS
  'Identifiant de requête du déclencheur (FR-021) ; NULL pour le planificateur in-process.';
