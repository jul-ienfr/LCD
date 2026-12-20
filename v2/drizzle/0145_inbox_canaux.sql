-- Inbox canaux — WhatsApp et OTA (spec 009, US5 / T110, T110b).
--
-- `whatsapp_configs` relie un numéro WhatsApp Cloud à son tenant : le webhook
-- reçoit un `phone_number_id`, jamais un tenant. Aucun secret ici (le jeton et
-- le verify token restent en variables d'environnement).
--
-- `messages_canal` garde les messages entrants des canaux externes, y compris
-- ceux d'un contact sans logement connu. Les messages programmés de séjour
-- restent dans `messages_voyageur` ; l'inbox fusionne les deux sources.

CREATE TABLE IF NOT EXISTS "whatsapp_configs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL UNIQUE REFERENCES "tenants"("id") ON DELETE CASCADE,
  "phone_number_id" text NOT NULL UNIQUE,
  "actif" boolean NOT NULL DEFAULT false,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "whatsapp_configs_phone_check" CHECK ("phone_number_id" <> '')
);--> statement-breakpoint

ALTER TABLE "whatsapp_configs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP POLICY IF EXISTS whatsapp_configs_isolation ON "whatsapp_configs";--> statement-breakpoint
CREATE POLICY whatsapp_configs_isolation ON "whatsapp_configs"
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lcd_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "whatsapp_configs" TO lcd_app;
  END IF;
END $$;--> statement-breakpoint

-- Le webhook reçoit un phone_number_id sans contexte tenant : cette fonction
-- SECURITY DEFINER fait la seule lecture cross-tenant nécessaire, et rien de
-- plus. Elle ne renvoie que des tenants dont la configuration est active.
CREATE OR REPLACE FUNCTION public.tenant_pour_phone_number_id(p_phone text)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT tenant_id
  FROM whatsapp_configs
  WHERE phone_number_id = p_phone AND actif
  LIMIT 1
$$;--> statement-breakpoint

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lcd_app') THEN
    GRANT EXECUTE ON FUNCTION public.tenant_pour_phone_number_id(text) TO lcd_app;
  END IF;
END $$;--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "messages_canal" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "fil_id" uuid NOT NULL REFERENCES "fils_voyageur"("id") ON DELETE CASCADE,
  "canal" text NOT NULL DEFAULT 'whatsapp',
  "sens" text NOT NULL DEFAULT 'entrant',
  "external_id" text,
  "expediteur" text,
  "destinataire" text,
  "contenu" text NOT NULL,
  "media_id" text,
  "media_type" text,
  "media_mime" text,
  "statut" text NOT NULL DEFAULT 'recu',
  "recu_le" timestamptz NOT NULL DEFAULT now(),
  "lu_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "messages_canal_canal_check" CHECK ("canal" IN ('whatsapp', 'ota')),
  CONSTRAINT "messages_canal_sens_check" CHECK ("sens" IN ('entrant', 'sortant')),
  CONSTRAINT "messages_canal_contenu_check" CHECK ("contenu" <> '')
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "messages_canal_tenant_canal_externe_uq"
  ON "messages_canal" ("tenant_id", "canal", "external_id")
  WHERE "external_id" IS NOT NULL;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "messages_canal_tenant_fil_idx"
  ON "messages_canal" ("tenant_id", "fil_id", "recu_le");--> statement-breakpoint

ALTER TABLE "messages_canal" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP POLICY IF EXISTS messages_canal_isolation ON "messages_canal";--> statement-breakpoint
CREATE POLICY messages_canal_isolation ON "messages_canal"
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lcd_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "messages_canal" TO lcd_app;
  END IF;
END $$;
