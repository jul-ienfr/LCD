-- Périmètre de logements : vue et droits par utilisateur et par groupe.
--
-- Chaque compte staff a une portée : `tenant` (tout le parc, défaut
-- historique — aucun compte existant ne change de comportement) ou
-- `restreinte` (seulement les logements nommés). Deux sources d'autorisation
-- se recouvrent : l'attribution directe (`logement_utilisateurs`) et les
-- groupes (`groupes_logements` + membres + droits). Le domaine
-- (`src/domain/perimetre.ts`) fusionne les niveaux ; une donnée de niveau
-- inconnu est ignorée, jamais promue.
--
-- Ce qui n'est PAS ici : aucune liste matérialisée de logements autorisés sur
-- le compte. Elle serait une seconde vérité, périmée à la première
-- modification d'un groupe. La portée se lit à la demande.
--
-- L'administrateur n'est pas contraint : sa portée reste `tenant`, et le
-- service refuse de la restreindre (`@/lib/server/perimetre`).

ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "portee_logements" text NOT NULL DEFAULT 'tenant';--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'users_portee_logements_check'
  ) THEN
    ALTER TABLE "users"
      ADD CONSTRAINT "users_portee_logements_check"
      CHECK ("portee_logements" IN ('tenant', 'restreinte'));
  END IF;
END $$;--> statement-breakpoint

-- 1. Groupes : un nom, un état, et deux rattachements (membres, logements).
CREATE TABLE IF NOT EXISTS "groupes_logements" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "nom" text NOT NULL,
  "description" text,
  "actif" boolean NOT NULL DEFAULT true,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "groupes_logements_tenant_nom_uq"
  ON "groupes_logements" ("tenant_id", "nom");--> statement-breakpoint

-- 2. Membres d'un groupe. Clé composite tenant inclus : un membre ne peut
--    jamais venir d'un autre espace.
CREATE TABLE IF NOT EXISTS "groupe_logements_membres" (
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "groupe_id" uuid NOT NULL REFERENCES "groupes_logements"("id") ON DELETE CASCADE,
  "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY ("tenant_id", "groupe_id", "user_id")
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "groupe_logements_membres_user_idx"
  ON "groupe_logements_membres" ("tenant_id", "user_id");--> statement-breakpoint

-- 3. Ce que le groupe ouvre : un logement, un niveau.
CREATE TABLE IF NOT EXISTS "groupe_logements_droits" (
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "groupe_id" uuid NOT NULL REFERENCES "groupes_logements"("id") ON DELETE CASCADE,
  "logement_id" uuid NOT NULL REFERENCES "logements"("id") ON DELETE CASCADE,
  "niveau" text NOT NULL DEFAULT 'gestion',
  "created_at" timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY ("tenant_id", "groupe_id", "logement_id")
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "groupe_logements_droits_logement_idx"
  ON "groupe_logements_droits" ("tenant_id", "logement_id");--> statement-breakpoint

-- 4. Attribution directe d'un compte à un logement.
CREATE TABLE IF NOT EXISTS "logement_utilisateurs" (
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "logement_id" uuid NOT NULL REFERENCES "logements"("id") ON DELETE CASCADE,
  "niveau" text NOT NULL DEFAULT 'gestion',
  "created_at" timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY ("tenant_id", "user_id", "logement_id")
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "logement_utilisateurs_logement_idx"
  ON "logement_utilisateurs" ("tenant_id", "logement_id");--> statement-breakpoint

-- 5. Niveaux bornés, sur les deux tables d'autorisation.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'groupe_logements_droits_niveau_check'
  ) THEN
    ALTER TABLE "groupe_logements_droits"
      ADD CONSTRAINT "groupe_logements_droits_niveau_check"
      CHECK ("niveau" IN ('lecture', 'gestion'));
  END IF;
END $$;--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'logement_utilisateurs_niveau_check'
  ) THEN
    ALTER TABLE "logement_utilisateurs"
      ADD CONSTRAINT "logement_utilisateurs_niveau_check"
      CHECK ("niveau" IN ('lecture', 'gestion'));
  END IF;
END $$;--> statement-breakpoint

-- 6. RLS par tenant sur les quatre nouvelles tables.
ALTER TABLE "groupes_logements" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "groupe_logements_membres" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "groupe_logements_droits" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "logement_utilisateurs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint

DROP POLICY IF EXISTS groupes_logements_isolation ON "groupes_logements";--> statement-breakpoint
CREATE POLICY groupes_logements_isolation ON "groupes_logements"
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint

DROP POLICY IF EXISTS groupe_logements_membres_isolation ON "groupe_logements_membres";--> statement-breakpoint
CREATE POLICY groupe_logements_membres_isolation ON "groupe_logements_membres"
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint

DROP POLICY IF EXISTS groupe_logements_droits_isolation ON "groupe_logements_droits";--> statement-breakpoint
CREATE POLICY groupe_logements_droits_isolation ON "groupe_logements_droits"
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint

DROP POLICY IF EXISTS logement_utilisateurs_isolation ON "logement_utilisateurs";--> statement-breakpoint
CREATE POLICY logement_utilisateurs_isolation ON "logement_utilisateurs"
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint

-- 7. Droits du rôle applicatif.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lcd_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "groupes_logements" TO lcd_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON "groupe_logements_membres" TO lcd_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON "groupe_logements_droits" TO lcd_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON "logement_utilisateurs" TO lcd_app;
  END IF;
END $$;