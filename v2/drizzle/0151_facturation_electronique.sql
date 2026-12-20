-- Facturation électronique intégrée au SaaS (spec 011, FR-013/FR-014, T043-T045).
--
-- 1. Cycle électronique et fichier stocké sur les factures existantes ;
-- 2. Paramètres pays / formats actifs par tenant ;
-- 3. Factures fournisseurs entrantes importées et rapprochées d'une dépense.
-- Aucun appel à une plateforme agréée externe : tout vit dans le SaaS.

ALTER TABLE "factures"
  ADD COLUMN IF NOT EXISTS "statut_electronique" text NOT NULL DEFAULT 'non_emise';--> statement-breakpoint
ALTER TABLE "factures"
  ADD COLUMN IF NOT EXISTS "format_electronique" text;--> statement-breakpoint
ALTER TABLE "factures"
  ADD COLUMN IF NOT EXISTS "fichier_electronique" text;--> statement-breakpoint
ALTER TABLE "factures"
  ADD COLUMN IF NOT EXISTS "electronique_tentatives" integer NOT NULL DEFAULT 0;--> statement-breakpoint
ALTER TABLE "factures"
  ADD COLUMN IF NOT EXISTS "electronique_derniere_erreur" text;--> statement-breakpoint
ALTER TABLE "factures"
  ADD COLUMN IF NOT EXISTS "electronique_emise_le" timestamptz;--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'factures_statut_electronique_valide'
  ) THEN
    ALTER TABLE "factures"
      ADD CONSTRAINT "factures_statut_electronique_valide"
      CHECK ("statut_electronique" IN ('non_emise', 'emise', 'echec', 'annulee'));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'factures_format_electronique_valide'
  ) THEN
    ALTER TABLE "factures"
      ADD CONSTRAINT "factures_format_electronique_valide"
      CHECK ("format_electronique" IS NULL OR "format_electronique" IN ('factur-x', 'ubl', 'cii'));
  END IF;
END $$;--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "parametres_facturation_electronique" (
  "tenant_id" uuid PRIMARY KEY REFERENCES "tenants"("id") ON DELETE CASCADE,
  "pays" text NOT NULL DEFAULT 'FR',
  "formats" text[] NOT NULL DEFAULT '{factur-x}',
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "parametres_facturation_pays_valide" CHECK ("pays" ~ '^[A-Z]{2}$'),
  CONSTRAINT "parametres_facturation_formats_valides"
    CHECK (array_length("formats", 1) >= 1 AND "formats" <@ ARRAY['factur-x', 'ubl', 'cii']::text[])
);--> statement-breakpoint
ALTER TABLE "parametres_facturation_electronique" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP POLICY IF EXISTS parametres_facturation_electronique_isolation ON "parametres_facturation_electronique";--> statement-breakpoint
CREATE POLICY parametres_facturation_electronique_isolation ON "parametres_facturation_electronique"
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lcd_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "parametres_facturation_electronique" TO lcd_app;
  END IF;
END $$;--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "factures_entrantes" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "empreinte" text NOT NULL,
  "format" text NOT NULL,
  "numero" text NOT NULL,
  "fournisseur_nom" text NOT NULL,
  "date_emission" date NOT NULL,
  "montant_ht_centimes" integer NOT NULL DEFAULT 0,
  "tva_centimes" integer NOT NULL DEFAULT 0,
  "montant_ttc_centimes" integer NOT NULL DEFAULT 0,
  "devise" text NOT NULL DEFAULT 'EUR',
  "statut" text NOT NULL DEFAULT 'a_rapprocher',
  "depense_id" uuid REFERENCES "depenses"("id") ON DELETE SET NULL,
  "rapprochee_le" timestamptz,
  "contenu_xml" text NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "factures_entrantes_format_valide"
    CHECK ("format" IN ('factur-x', 'ubl', 'cii')),
  CONSTRAINT "factures_entrantes_statut_valide"
    CHECK ("statut" IN ('a_rapprocher', 'rapprochee')),
  CONSTRAINT "factures_entrantes_montants_valides"
    CHECK ("montant_ht_centimes" >= 0 AND "tva_centimes" >= 0 AND "montant_ttc_centimes" >= 0)
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "factures_entrantes_tenant_empreinte_uq"
  ON "factures_entrantes" ("tenant_id", "empreinte");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "factures_entrantes_tenant_statut_idx"
  ON "factures_entrantes" ("tenant_id", "statut", "date_emission");--> statement-breakpoint
ALTER TABLE "factures_entrantes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP POLICY IF EXISTS factures_entrantes_isolation ON "factures_entrantes";--> statement-breakpoint
CREATE POLICY factures_entrantes_isolation ON "factures_entrantes"
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lcd_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "factures_entrantes" TO lcd_app;
  END IF;
END $$;
