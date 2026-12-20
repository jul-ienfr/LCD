-- Agent local de l'appartement — file de commandes sortante (2026-12).
--
-- LCD est hébergé hors de l'appartement : il ne peut joindre ni la box
-- opérateur ni Home Assistant sur le LAN. L'agent local, qui vit dans
-- l'appartement, interroge LCD en sortant (HTTPS public ou tunnel WireGuard,
-- au choix par site) et exécute les commandes sur place. Aucun port entrant
-- n'est ouvert dans l'appartement.
--
-- Deux principes :
--  - le jeton de l'agent est propre au site et seule son empreinte SHA-256 est
--    stockée (`agent_token_hash`) ; le clair n'est affiché qu'une fois ;
--  - une commande est réclamée atomiquement avec un bail (`FOR UPDATE SKIP
--    LOCKED`), puis terminée avec un résultat. Une commande expirée n'est
--    jamais rejouée : l'utilisateur relance l'action.
--
-- Aucun secret de box ne transite par cette table : le payload ne porte que
-- des paramètres logiques (code logement, SSID, clé générée côté LCD pour le
-- réseau principal). Les identifiants d'administration des box restent dans
-- `WIFI_BOX_CONFIG`, sur l'agent.

ALTER TABLE "lcd_sites"
  ADD COLUMN IF NOT EXISTS "agent_token_hash" text;--> statement-breakpoint
ALTER TABLE "lcd_sites"
  ADD COLUMN IF NOT EXISTS "agent_token_prefixe" text;--> statement-breakpoint
ALTER TABLE "lcd_sites"
  ADD COLUMN IF NOT EXISTS "agent_transport" text NOT NULL DEFAULT 'https';--> statement-breakpoint
ALTER TABLE "lcd_sites"
  ADD COLUMN IF NOT EXISTS "agent_dernier_contact_le" timestamptz;--> statement-breakpoint
ALTER TABLE "lcd_sites"
  ADD COLUMN IF NOT EXISTS "agent_version" text;--> statement-breakpoint

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'lcd_sites_agent_transport_check'
  ) THEN
    ALTER TABLE "lcd_sites"
      ADD CONSTRAINT "lcd_sites_agent_transport_check"
      CHECK ("agent_transport" IN ('https', 'wireguard'));
  END IF;
END $$;--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "lcd_sites_agent_token_uq"
  ON "lcd_sites" ("agent_token_hash")
  WHERE "agent_token_hash" IS NOT NULL;--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "commandes_locales" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "site_id" uuid NOT NULL REFERENCES "lcd_sites"("id") ON DELETE CASCADE,
  "logement_id" uuid REFERENCES "logements"("id") ON DELETE SET NULL,
  "type" text NOT NULL,
  "ref" text NOT NULL,
  "payload" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "statut" text NOT NULL DEFAULT 'en_attente',
  "pris_par" text,
  "verrouille_jusqua" timestamptz,
  "resultat" jsonb,
  "erreur" text,
  "tentatives" integer NOT NULL DEFAULT 0,
  "expire_le" timestamptz NOT NULL,
  "applique_le" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "termine_le" timestamptz,
  CONSTRAINT "commandes_locales_type_check"
    CHECK ("type" IN ('wifi_invite_creer', 'wifi_principal_changer')),
  CONSTRAINT "commandes_locales_statut_check"
    CHECK ("statut" IN ('en_attente', 'en_cours', 'reussie', 'echec', 'expiree')),
  CONSTRAINT "commandes_locales_ref_check" CHECK ("ref" <> '')
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "commandes_locales_site_ref_uq"
  ON "commandes_locales" ("site_id", "ref");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "commandes_locales_site_statut_idx"
  ON "commandes_locales" ("site_id", "statut", "created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "commandes_locales_logement_idx"
  ON "commandes_locales" ("logement_id", "created_at");--> statement-breakpoint

ALTER TABLE "commandes_locales" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint

DROP POLICY IF EXISTS commandes_locales_isolation ON "commandes_locales";--> statement-breakpoint
CREATE POLICY commandes_locales_isolation ON "commandes_locales"
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint

-- Lecture du site AVANT que le tenant ne soit connu : l'agent présente son
-- jeton, et c'est cette fonction qui retrouve son site. Ne retourne qu'une
-- ligne, jamais le hash ni aucun autre secret.
CREATE OR REPLACE FUNCTION lcd_site_par_jeton_agent(p_hash text)
RETURNS TABLE (
  id uuid,
  tenant_id uuid,
  code text,
  nom text,
  box_id text,
  base_url text,
  runtime text,
  actif boolean,
  agent_transport text,
  agent_token_prefixe text,
  agent_dernier_contact_le timestamp with time zone,
  agent_version text
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT s.id, s.tenant_id, s.code, s.nom, s.box_id, s.base_url, s.runtime,
         s.actif, s.agent_transport, s.agent_token_prefixe,
         s.agent_dernier_contact_le, s.agent_version
  FROM lcd_sites s
  WHERE s.agent_token_hash = p_hash
  LIMIT 1;
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION lcd_site_par_jeton_agent(text) FROM PUBLIC;--> statement-breakpoint

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lcd_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "commandes_locales" TO lcd_app;
    GRANT EXECUTE ON FUNCTION lcd_site_par_jeton_agent(text) TO lcd_app;
  END IF;
END $$;
