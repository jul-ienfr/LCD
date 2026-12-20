-- Snapshots journaliers des KPI globaux, par tenant.
--
-- Ils figent l'historique sans recalculer les réservations à chaque lecture et
-- servent à l'endpoint d'historique de l'API v1. Aucune donnée personnelle.

CREATE TABLE IF NOT EXISTS "statistiques_snapshots" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "date" date NOT NULL,
  "kpi" text NOT NULL,
  "valeur" bigint NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now()
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "statistiques_snapshots_tenant_date_kpi_uq"
  ON "statistiques_snapshots" ("tenant_id", "date", "kpi");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "statistiques_snapshots_tenant_date_idx"
  ON "statistiques_snapshots" ("tenant_id", "date");--> statement-breakpoint

ALTER TABLE "statistiques_snapshots" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP POLICY IF EXISTS statistiques_snapshots_isolation ON "statistiques_snapshots";--> statement-breakpoint
CREATE POLICY statistiques_snapshots_isolation ON "statistiques_snapshots"
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lcd_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "statistiques_snapshots" TO lcd_app;
  END IF;
END $$;
