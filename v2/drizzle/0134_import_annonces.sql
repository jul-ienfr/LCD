-- Import d'annonce (spec 009, US3 / M16).
--
-- Le brouillon d'import est conservé pour la traçabilité : ce qui a été lu,
-- ce qui a été proposé, et le logement créé. Aucune photo n'est copiée ici :
-- `donnees.photos` ne contient que des URLs observées, jamais recopiées à
-- chaud dans le site public.

CREATE TABLE IF NOT EXISTS "import_annonces" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "url_source" text,
  "statut" text NOT NULL DEFAULT 'brouillon',
  "donnees" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "logement_id" uuid REFERENCES "logements"("id") ON DELETE SET NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "import_annonces_statut_check"
    CHECK ("statut" IN ('brouillon', 'valide', 'ignore'))
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "import_annonces_tenant_url_uq"
  ON "import_annonces" ("tenant_id", "url_source")
  WHERE "url_source" IS NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "import_annonces_tenant_statut_idx"
  ON "import_annonces" ("tenant_id", "statut", "created_at");--> statement-breakpoint

ALTER TABLE "import_annonces" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint

DROP POLICY IF EXISTS import_annonces_isolation ON "import_annonces";--> statement-breakpoint
CREATE POLICY import_annonces_isolation ON "import_annonces"
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lcd_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "import_annonces" TO lcd_app;
  END IF;
END $$;
