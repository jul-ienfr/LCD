-- Recommandations de lieux du guide voyageur (spec 009, US6 / T131-T132).
--
-- Chaque lieu appartient à un logement. `visible_guide` décide de son
-- affichage public ; l'ordre permet de mettre en avant les adresses utiles.
-- Aucune donnée personnelle : nom, catégorie, adresse, lien, description.

CREATE TABLE IF NOT EXISTS "recommandations_guide" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "logement_id" uuid NOT NULL REFERENCES "logements"("id") ON DELETE CASCADE,
  "nom" text NOT NULL,
  "categorie" text NOT NULL DEFAULT 'autre',
  "adresse" text,
  "url" text,
  "description" text,
  "visible_guide" boolean NOT NULL DEFAULT true,
  "ordre" integer NOT NULL DEFAULT 0,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "recommandations_guide_nom_check" CHECK ("nom" <> ''),
  CONSTRAINT "recommandations_guide_categorie_check"
    CHECK ("categorie" IN ('restaurant', 'cafe', 'commerce', 'activite', 'plage', 'service', 'autre'))
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "recommandations_guide_tenant_logement_idx"
  ON "recommandations_guide" ("tenant_id", "logement_id", "visible_guide", "ordre");--> statement-breakpoint

ALTER TABLE "recommandations_guide" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP POLICY IF EXISTS recommandations_guide_isolation ON "recommandations_guide";--> statement-breakpoint
CREATE POLICY recommandations_guide_isolation ON "recommandations_guide"
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lcd_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "recommandations_guide" TO lcd_app;
  END IF;
END $$;
