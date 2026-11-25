-- Spec 006, US5 (FR-048, FR-051) — dépenses et zones opérationnelles.
--
-- `zones_operationnelles` : référentiel par tenant (nom, couleur, description).
-- `logements.zone_id` rattache un logement à une zone (facultatif) ; le
-- planning et le dispatch filtrent dessus.
--
-- `depenses` : saisie avec justificatif et imputation (`bien`, `proprietaire`,
-- `espace`). Une dépense imputée à un bien alimente les charges du relevé
-- propriétaire ; le justificatif est stocké côté fichiers (clé de stockage),
-- jamais dans la base.

CREATE TABLE IF NOT EXISTS "zones_operationnelles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"nom" text NOT NULL,
	"couleur" text,
	"description" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "zones_operationnelles" ADD CONSTRAINT "zones_operationnelles_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "zones_operationnelles_tenant_nom_uq" ON "zones_operationnelles" USING btree ("tenant_id","nom");--> statement-breakpoint
ALTER TABLE "zones_operationnelles" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'zones_operationnelles'
      AND policyname = 'zones_operationnelles_isolation'
  ) THEN
    CREATE POLICY zones_operationnelles_isolation ON "zones_operationnelles"
      USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
      WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
  END IF;
END $$;--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lcd_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "zones_operationnelles" TO lcd_app;
  END IF;
END $$;--> statement-breakpoint

ALTER TABLE "logements" ADD COLUMN IF NOT EXISTS "zone_id" uuid;--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'logements_zone_id_zones_operationnelles_id_fk'
  ) THEN
    ALTER TABLE "logements"
      ADD CONSTRAINT "logements_zone_id_zones_operationnelles_id_fk"
      FOREIGN KEY ("zone_id") REFERENCES "zones_operationnelles"("id")
      ON DELETE set null ON UPDATE no action;
  END IF;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "logements_tenant_zone_idx" ON "logements" USING btree ("tenant_id","zone_id");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "depenses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"logement_id" uuid,
	"proprietaire_id" text,
	"imputation" text DEFAULT 'bien' NOT NULL,
	"categorie" text NOT NULL,
	"libelle" text NOT NULL,
	"montant_centimes" integer NOT NULL,
	"date_depense" date NOT NULL,
	"justificatif_cle" text,
	"justificatif_nom" text,
	"justificatif_type" text,
	"justificatif_taille" integer,
	"note" text,
	"cree_par" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "depenses" ADD CONSTRAINT "depenses_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "depenses" ADD CONSTRAINT "depenses_logement_id_logements_id_fk" FOREIGN KEY ("logement_id") REFERENCES "public"."logements"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "depenses" ADD CONSTRAINT "depenses_proprietaire_id_users_id_fk" FOREIGN KEY ("proprietaire_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "depenses" ADD CONSTRAINT "depenses_imputation_check" CHECK ("imputation" IN ('bien', 'proprietaire', 'espace'));--> statement-breakpoint
ALTER TABLE "depenses" ADD CONSTRAINT "depenses_montant_check" CHECK ("montant_centimes" > 0);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "depenses_tenant_date_idx" ON "depenses" USING btree ("tenant_id","date_depense");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "depenses_tenant_logement_idx" ON "depenses" USING btree ("tenant_id","logement_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "depenses_tenant_proprietaire_idx" ON "depenses" USING btree ("tenant_id","proprietaire_id");--> statement-breakpoint
ALTER TABLE "depenses" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'depenses'
      AND policyname = 'depenses_isolation'
  ) THEN
    CREATE POLICY depenses_isolation ON "depenses"
      USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
      WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
  END IF;
END $$;--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lcd_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "depenses" TO lcd_app;
  END IF;
END $$;
