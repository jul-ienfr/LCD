-- Spec 006, FR-049 — annuaire des prestataires.
--
-- Le profil prestataire complète le compte `users` (rôle `presta`) sans créer
-- de table d'identité parallèle : téléphone, spécialités (types de mission) et
-- tarif horaire indicatif. `prestataire_zones` porte le rattachement aux
-- zones opérationnelles ; une liste vide signifie « toutes les zones » afin de
-- ne pas rendre indispatchables les comptes historiques.
--
-- Le trigger `prestataire_zones_meme_tenant` ferme le contournement
-- inter-tenant : un rattachement ne peut viser qu'un prestataire et une zone
-- du même tenant, quel que soit le chemin d'écriture.

ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "telephone" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "specialites" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "tarif_horaire_centimes" integer;--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'users_telephone_check'
  ) THEN
    ALTER TABLE "users"
      ADD CONSTRAINT "users_telephone_check"
      CHECK ("telephone" IS NULL OR ("telephone" = btrim("telephone") AND char_length("telephone") BETWEEN 1 AND 30));
  END IF;
END $$;--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'users_tarif_horaire_check'
  ) THEN
    ALTER TABLE "users"
      ADD CONSTRAINT "users_tarif_horaire_check"
      CHECK ("tarif_horaire_centimes" IS NULL OR ("tarif_horaire_centimes" >= 0 AND "tarif_horaire_centimes" <= 10000000));
  END IF;
END $$;--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'users_specialites_check'
  ) THEN
    ALTER TABLE "users"
      ADD CONSTRAINT "users_specialites_check"
      CHECK ("specialites" <@ ARRAY['menage','maintenance','accueil','autre']::text[]);
  END IF;
END $$;--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "prestataire_zones" (
	"tenant_id" uuid NOT NULL,
	"prestataire_id" text NOT NULL,
	"zone_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'prestataire_zones_tenant_id_tenants_id_fk'
  ) THEN
    ALTER TABLE "prestataire_zones"
      ADD CONSTRAINT "prestataire_zones_tenant_id_tenants_id_fk"
      FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;
  END IF;
END $$;--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'prestataire_zones_prestataire_id_users_id_fk'
  ) THEN
    ALTER TABLE "prestataire_zones"
      ADD CONSTRAINT "prestataire_zones_prestataire_id_users_id_fk"
      FOREIGN KEY ("prestataire_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  END IF;
END $$;--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'prestataire_zones_zone_id_zones_operationnelles_id_fk'
  ) THEN
    ALTER TABLE "prestataire_zones"
      ADD CONSTRAINT "prestataire_zones_zone_id_zones_operationnelles_id_fk"
      FOREIGN KEY ("zone_id") REFERENCES "public"."zones_operationnelles"("id") ON DELETE cascade ON UPDATE no action;
  END IF;
END $$;--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'prestataire_zones_pkey'
  ) THEN
    ALTER TABLE "prestataire_zones"
      ADD CONSTRAINT "prestataire_zones_pkey" PRIMARY KEY ("tenant_id","prestataire_id","zone_id");
  END IF;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "prestataire_zones_tenant_zone_idx" ON "prestataire_zones" USING btree ("tenant_id","zone_id");--> statement-breakpoint
ALTER TABLE "prestataire_zones" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'prestataire_zones'
      AND policyname = 'prestataire_zones_isolation'
  ) THEN
    CREATE POLICY prestataire_zones_isolation ON "prestataire_zones"
      USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
      WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
  END IF;
END $$;--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lcd_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "prestataire_zones" TO lcd_app;
  END IF;
END $$;--> statement-breakpoint

CREATE OR REPLACE FUNCTION verifier_prestataire_zone_meme_tenant()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM users u
    WHERE u.id = NEW.prestataire_id
      AND u.tenant_id = NEW.tenant_id
      AND u.role = 'presta'
  ) THEN
    RAISE EXCEPTION 'Le prestataire % n''appartient pas au tenant.', NEW.prestataire_id
      USING ERRCODE = '23514';
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM zones_operationnelles z
    WHERE z.id = NEW.zone_id
      AND z.tenant_id = NEW.tenant_id
  ) THEN
    RAISE EXCEPTION 'La zone % n''appartient pas au tenant du prestataire.', NEW.zone_id
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint

DROP TRIGGER IF EXISTS "prestataire_zones_meme_tenant" ON "prestataire_zones";--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "prestataire_zones_meme_tenant"
AFTER INSERT OR UPDATE ON "prestataire_zones"
DEFERRABLE INITIALLY IMMEDIATE
FOR EACH ROW
EXECUTE FUNCTION verifier_prestataire_zone_meme_tenant();--> statement-breakpoint

REVOKE ALL ON FUNCTION verifier_prestataire_zone_meme_tenant() FROM public;
