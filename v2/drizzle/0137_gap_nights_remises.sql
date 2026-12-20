-- Gap nights, remise long séjour et plancher (spec 009, US4 / T094, T095).
--
-- Une gap night est une nuit libre isolée entre deux séjours : elle se vend
-- moins cher pour combler le trou, sans jamais descendre sous le plancher.
-- La remise long séjour s'applique au devis direct à partir d'un nombre de
-- nuits. Le plancher est un montant par logement, en centimes.

ALTER TABLE "logements"
  ADD COLUMN IF NOT EXISTS "prix_plancher_centimes" integer NOT NULL DEFAULT 0;--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "gap_nights" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "logement_id" uuid REFERENCES "logements"("id") ON DELETE CASCADE,
  "nuits_max" integer NOT NULL DEFAULT 1,
  "remise_bp" integer NOT NULL,
  "actif" boolean NOT NULL DEFAULT true,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "gap_nights_nuits_check" CHECK ("nuits_max" BETWEEN 1 AND 14),
  CONSTRAINT "gap_nights_remise_check" CHECK ("remise_bp" BETWEEN 0 AND 9000)
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "gap_nights_tenant_logement_idx"
  ON "gap_nights" ("tenant_id", "logement_id", "actif");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "remises_sejour" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "logement_id" uuid REFERENCES "logements"("id") ON DELETE CASCADE,
  "nuits_min" integer NOT NULL,
  "remise_bp" integer NOT NULL,
  "actif" boolean NOT NULL DEFAULT true,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "remises_sejour_nuits_check" CHECK ("nuits_min" BETWEEN 2 AND 60),
  CONSTRAINT "remises_sejour_remise_check" CHECK ("remise_bp" BETWEEN 0 AND 9000)
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "remises_sejour_tenant_logement_idx"
  ON "remises_sejour" ("tenant_id", "logement_id", "actif");--> statement-breakpoint

ALTER TABLE "gap_nights" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP POLICY IF EXISTS gap_nights_isolation ON "gap_nights";--> statement-breakpoint
CREATE POLICY gap_nights_isolation ON "gap_nights"
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint

ALTER TABLE "remises_sejour" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP POLICY IF EXISTS remises_sejour_isolation ON "remises_sejour";--> statement-breakpoint
CREATE POLICY remises_sejour_isolation ON "remises_sejour"
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lcd_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "gap_nights" TO lcd_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON "remises_sejour" TO lcd_app;
  END IF;
END $$;
