-- Spec 007 — appairage logement / box / porte (intercom Ring).
--
-- Trois niveaux : un site porte une box Home Assistant, un site contient des
-- intercoms (appareils Ring), et une porte est l'unité qu'on autorise et qu'on
-- ouvre. L'autorisation vit dans `portes_logements` (N..N) : c'est ce qui rend
-- la topologie « un Ring par site » (hall partagé) et « un Ring par logement »
-- deux remplissages de la même table, sans branche de code.
--
-- Aucun entity_id Home Assistant, aucun jeton : `script_cible` est un nom
-- logique, `jeton_ref` / `compte_ring_ref` des références au vault.

CREATE TABLE IF NOT EXISTS "lcd_sites" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "code" text NOT NULL,
  "nom" text NOT NULL,
  "box_id" text NOT NULL,
  "base_url" text NOT NULL,
  "runtime" text NOT NULL DEFAULT 'ha',
  "jeton_ref" text,
  "actif" boolean NOT NULL DEFAULT true,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "lcd_sites_base_url_https_check" CHECK ("base_url" LIKE 'https://%'),
  CONSTRAINT "lcd_sites_runtime_check" CHECK ("runtime" IN ('ha', 'moli'))
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "lcd_sites_tenant_code_uq"
  ON "lcd_sites" ("tenant_id", "code");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "lcd_sites_tenant_box_uq"
  ON "lcd_sites" ("tenant_id", "box_id");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "intercoms" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "site_id" uuid NOT NULL REFERENCES "lcd_sites"("id") ON DELETE CASCADE,
  "device_api_id" integer NOT NULL,
  "kind" text NOT NULL,
  "libelle" text NOT NULL,
  "compte_ring_ref" text,
  "actif" boolean NOT NULL DEFAULT true,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "intercoms_kind_check" CHECK ("kind" IN ('audio', 'video'))
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "intercoms_site_device_uq"
  ON "intercoms" ("site_id", "device_api_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "intercoms_tenant_idx"
  ON "intercoms" ("tenant_id");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "portes" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "site_id" uuid NOT NULL REFERENCES "lcd_sites"("id") ON DELETE CASCADE,
  "intercom_id" uuid REFERENCES "intercoms"("id") ON DELETE SET NULL,
  "code" text NOT NULL,
  "type" text NOT NULL,
  "script_cible" text NOT NULL,
  "guard_profile" text NOT NULL DEFAULT 'standard',
  "actif" boolean NOT NULL DEFAULT true,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "portes_type_check" CHECK ("type" IN ('gache_immeuble', 'gache_logement', 'portail')),
  CONSTRAINT "portes_guard_profile_check" CHECK ("guard_profile" IN ('standard', 'strict', 'libre')),
  CONSTRAINT "portes_cible_check" CHECK ("script_cible" <> '')
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "portes_site_code_uq"
  ON "portes" ("site_id", "code");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "portes_tenant_idx"
  ON "portes" ("tenant_id");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "portes_logements" (
  "porte_id" uuid NOT NULL REFERENCES "portes"("id") ON DELETE CASCADE,
  "logement_id" uuid NOT NULL REFERENCES "logements"("id") ON DELETE CASCADE,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY ("porte_id", "logement_id")
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "portes_logements_logement_idx"
  ON "portes_logements" ("logement_id");--> statement-breakpoint

ALTER TABLE "logements"
  ADD COLUMN IF NOT EXISTS "site_id" uuid REFERENCES "lcd_sites"("id") ON DELETE SET NULL;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "logements_tenant_site_idx"
  ON "logements" ("tenant_id", "site_id");--> statement-breakpoint

-- RLS : même politique que les tables métier (0001_rls.sql). La vérification
-- d'appartenance (logement, porte) est faite dans la requête de résolution,
-- sous cette politique : un box_id d'un autre tenant reste inatteignable.
ALTER TABLE "lcd_sites" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "intercoms" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "portes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "portes_logements" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint

CREATE POLICY lcd_sites_isolation ON "lcd_sites"
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint

CREATE POLICY intercoms_isolation ON "intercoms"
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint

CREATE POLICY portes_isolation ON "portes"
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint

CREATE POLICY portes_logements_isolation ON "portes_logements"
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint

-- Invariant I1 : une association n'enjambe jamais deux tenants. PostgreSQL ne
-- peut pas exprimer un FK composite vers deux tables : trigger dédié, même
-- modèle que verifier_zone_logement_meme_tenant (0118).
CREATE OR REPLACE FUNCTION verifier_porte_logement_meme_tenant()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM portes p
    JOIN logements l ON l.id = NEW.logement_id
    WHERE p.id = NEW.porte_id
      AND p.tenant_id = NEW.tenant_id
      AND l.tenant_id = NEW.tenant_id
  ) THEN
    RAISE EXCEPTION 'L''association porte/logement n''appartient pas au même tenant.'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint

DROP TRIGGER IF EXISTS "portes_logements_meme_tenant" ON "portes_logements";--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "portes_logements_meme_tenant"
AFTER INSERT OR UPDATE ON "portes_logements"
DEFERRABLE INITIALLY IMMEDIATE
FOR EACH ROW
EXECUTE FUNCTION verifier_porte_logement_meme_tenant();--> statement-breakpoint

REVOKE ALL ON FUNCTION verifier_porte_logement_meme_tenant() FROM public;

--> statement-breakpoint
-- Webhook entrant (FR-014) : la box ne connaît que le code de son site, pas
-- son tenant. Cette fonction SECURITY DEFINER est le seul point qui traverse
-- la RLS, et elle ne retourne que l'identifiant et le tenant du site.
CREATE OR REPLACE FUNCTION tenant_du_site(p_code text)
RETURNS TABLE (site_id uuid, tenant_id uuid)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT id, tenant_id FROM lcd_sites WHERE code = p_code AND actif LIMIT 1;
$$;

REVOKE ALL ON FUNCTION tenant_du_site(text) FROM public;
GRANT EXECUTE ON FUNCTION tenant_du_site(text) TO lcd_app;
