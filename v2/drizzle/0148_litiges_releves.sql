-- Contestation d'un relevé propriétaire.
--
-- Un propriétaire ouvre un litige sur un relevé archivé ; le staff le résout
-- avec un motif de décision. Une seule contestation par relevé : la résolution
-- se met à jour au lieu d'empiler des doublons.

CREATE TABLE IF NOT EXISTS "litiges_releves" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "releve_id" uuid NOT NULL REFERENCES "releves_proprietaires"("id") ON DELETE CASCADE,
  "proprietaire_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "motif" text NOT NULL,
  "description" text NOT NULL DEFAULT '',
  "statut" text NOT NULL DEFAULT 'ouvert',
  "resolution" text,
  "resolu_le" timestamptz,
  "resolu_par" text REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "litiges_releves_motif_valide"
    CHECK ("motif" IN ('montant', 'commission', 'charges', 'sejours', 'autre')),
  CONSTRAINT "litiges_releves_statut_valide"
    CHECK ("statut" IN ('ouvert', 'accepte', 'refuse'))
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "litiges_releves_releve_uq"
  ON "litiges_releves" ("tenant_id", "releve_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "litiges_releves_tenant_statut_idx"
  ON "litiges_releves" ("tenant_id", "statut", "created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "litiges_releves_proprietaire_idx"
  ON "litiges_releves" ("tenant_id", "proprietaire_id", "created_at");--> statement-breakpoint

ALTER TABLE "litiges_releves" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP POLICY IF EXISTS litiges_releves_isolation ON "litiges_releves";--> statement-breakpoint
CREATE POLICY litiges_releves_isolation ON "litiges_releves"
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lcd_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "litiges_releves" TO lcd_app;
  END IF;
END $$;
