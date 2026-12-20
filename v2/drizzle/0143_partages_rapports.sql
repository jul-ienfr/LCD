-- Partage d'un rapport statistique par lien tokenisé, en lecture seule.
--
-- Le jeton ne donne accès qu'aux agrégats de la période et de la zone
-- enregistrées à sa création ; il expire et ne contient aucune donnée
-- personnelle.

CREATE TABLE IF NOT EXISTS "partages_rapports" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "token" text NOT NULL,
  "debut" date NOT NULL,
  "fin" date NOT NULL,
  "zone_id" uuid REFERENCES "zones_operationnelles"("id") ON DELETE SET NULL,
  "expire_le" timestamptz NOT NULL,
  "cree_par" text,
  "created_at" timestamptz NOT NULL DEFAULT now()
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "partages_rapports_token_uq"
  ON "partages_rapports" ("token");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "partages_rapports_tenant_idx"
  ON "partages_rapports" ("tenant_id", "created_at");--> statement-breakpoint

ALTER TABLE "partages_rapports" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP POLICY IF EXISTS partages_rapports_isolation ON "partages_rapports";--> statement-breakpoint
CREATE POLICY partages_rapports_isolation ON "partages_rapports"
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lcd_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "partages_rapports" TO lcd_app;
  END IF;
END $$;
