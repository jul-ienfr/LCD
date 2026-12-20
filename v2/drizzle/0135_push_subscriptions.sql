-- Abonnements aux notifications push web (spec 009, US10 / M14).
--
-- Un abonnement appartient à un utilisateur et à un tenant. L'endpoint est
-- unique : un même navigateur ne crée pas de doublon. Aucune clé privée VAPID
-- n'est stockée ici ; seules les clés publiques de l'abonnement le sont.

CREATE TABLE IF NOT EXISTS "push_subscriptions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "user_id" text NOT NULL,
  "endpoint" text NOT NULL,
  "p256dh" text NOT NULL,
  "auth" text NOT NULL,
  "user_agent" text,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "push_subscriptions_endpoint_check" CHECK ("endpoint" <> ''),
  CONSTRAINT "push_subscriptions_p256dh_check" CHECK ("p256dh" <> ''),
  CONSTRAINT "push_subscriptions_auth_check" CHECK ("auth" <> '')
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "push_subscriptions_endpoint_uq"
  ON "push_subscriptions" ("endpoint");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "push_subscriptions_tenant_user_idx"
  ON "push_subscriptions" ("tenant_id", "user_id");--> statement-breakpoint

ALTER TABLE "push_subscriptions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint

DROP POLICY IF EXISTS push_subscriptions_isolation ON "push_subscriptions";--> statement-breakpoint
CREATE POLICY push_subscriptions_isolation ON "push_subscriptions"
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lcd_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "push_subscriptions" TO lcd_app;
  END IF;
END $$;
