-- Tarification par saison, last-minute et canal (spec 009, US4 / M5, M8, M9).
--
-- Les prix restent des entiers en centimes. Une saison remplace le prix de
-- base sur sa période ; elle peut viser un logement ou tout le tenant
-- (`logement_id` null). Une règle last-minute ne s'applique qu'à une date
-- future, dans sa fenêtre, et jamais sous le plancher du logement.

CREATE TABLE IF NOT EXISTS "saisons" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "logement_id" uuid REFERENCES "logements"("id") ON DELETE CASCADE,
  "nom" text NOT NULL,
  "debut" date NOT NULL,
  "fin" date NOT NULL,
  "prix_nuit_centimes" integer NOT NULL,
  "priorite" integer NOT NULL DEFAULT 0,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "saisons_dates_check" CHECK ("fin" > "debut"),
  CONSTRAINT "saisons_prix_check" CHECK ("prix_nuit_centimes" > 0),
  CONSTRAINT "saisons_nom_check" CHECK ("nom" <> '')
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "saisons_tenant_logement_dates_idx"
  ON "saisons" ("tenant_id", "logement_id", "debut", "fin");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "regles_last_minute" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "logement_id" uuid REFERENCES "logements"("id") ON DELETE CASCADE,
  "jours_avant" integer NOT NULL,
  "remise_bp" integer NOT NULL,
  "actif" boolean NOT NULL DEFAULT true,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "regles_last_minute_jours_check" CHECK ("jours_avant" BETWEEN 0 AND 60),
  CONSTRAINT "regles_last_minute_remise_check" CHECK ("remise_bp" BETWEEN 0 AND 9000)
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "regles_last_minute_tenant_logement_idx"
  ON "regles_last_minute" ("tenant_id", "logement_id", "actif");--> statement-breakpoint

ALTER TABLE "canaux"
  ADD COLUMN IF NOT EXISTS "prix_mode" text NOT NULL DEFAULT 'regle';--> statement-breakpoint
ALTER TABLE "canaux"
  ADD COLUMN IF NOT EXISTS "prix_valeur" integer NOT NULL DEFAULT 0;--> statement-breakpoint

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'canaux_prix_mode_check'
  ) THEN
    ALTER TABLE "canaux"
      ADD CONSTRAINT "canaux_prix_mode_check"
      CHECK ("prix_mode" IN ('regle', 'fixe'));
  END IF;
END $$;--> statement-breakpoint

ALTER TABLE "saisons" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP POLICY IF EXISTS saisons_isolation ON "saisons";--> statement-breakpoint
CREATE POLICY saisons_isolation ON "saisons"
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint

ALTER TABLE "regles_last_minute" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP POLICY IF EXISTS regles_last_minute_isolation ON "regles_last_minute";--> statement-breakpoint
CREATE POLICY regles_last_minute_isolation ON "regles_last_minute"
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lcd_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "saisons" TO lcd_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON "regles_last_minute" TO lcd_app;
  END IF;
END $$;
