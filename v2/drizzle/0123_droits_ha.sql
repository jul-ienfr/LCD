-- Spec 008 — contrôle du Home Assistant depuis LCD.
--
-- Trois tables et trois colonnes. Le principe : LCD décide (droits, fenêtre),
-- HA exécute, et la trace est écrite une fois par demande.
--
-- Ce qui n'est PAS ici, volontairement :
--   - aucune fenêtre stockée. Elle se dérive de `reservations` à chaque appel
--     (`src/domain/ha/fenetre.ts`). Une table de fenêtres créerait une seconde
--     vérité qui divergerait au premier déplacement.
--   - aucun entity_id Home Assistant : `cible` est un nom logique, résolu par
--     `capacites.yaml` côté box.
--   - aucun jeton, aucun secret : uniquement des références.

-- 1. Droits : qui peut quoi, sur quel logement, à quel niveau.
--    `niveau` distingue ce qui reste après le départ (informations) de ce qui
--    s'arrête (le logement).
CREATE TABLE IF NOT EXISTS "droits_ha" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "logement_id" uuid NOT NULL REFERENCES "logements"("id") ON DELETE CASCADE,
  "profil" text NOT NULL,
  "niveau" text NOT NULL DEFAULT 'action',
  "capacite" text NOT NULL,
  "cible" text NOT NULL,
  "limites" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "source" text NOT NULL,
  "actif" boolean NOT NULL DEFAULT true,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "droits_ha_profil_check"
    CHECK ("profil" IN ('admin', 'gestionnaire', 'proprietaire', 'voyageur')),
  CONSTRAINT "droits_ha_niveau_check"
    CHECK ("niveau" IN ('lecture', 'action')),
  CONSTRAINT "droits_ha_source_check"
    CHECK ("source" IN ('role', 'sejour'))
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "droits_ha_unique"
  ON "droits_ha" ("logement_id", "profil", "capacite", "cible");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "droits_ha_tenant_logement_idx"
  ON "droits_ha" ("tenant_id", "logement_id");--> statement-breakpoint

-- 2. Clôtures : un départ anticipé doit être daté et attribué. Une réservation
--    `terminee` ne dit pas QUAND quelqu'un est parti ; c'est ce qui coupe
--    l'accès à 14 h 01 plutôt qu'à la fin prévue.
CREATE TABLE IF NOT EXISTS "clotures_sejour" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "reservation_id" uuid NOT NULL REFERENCES "reservations"("id") ON DELETE CASCADE,
  "fin_reelle" timestamptz NOT NULL,
  "acteur" text NOT NULL,
  "motif" text NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "clotures_sejour_motif_check"
    CHECK ("motif" IN ('voyageur', 'gestionnaire', 'fin_naturelle'))
);--> statement-breakpoint

-- Une seule clôture par séjour : la première fait foi, un rejeu est idempotent.
CREATE UNIQUE INDEX IF NOT EXISTS "clotures_sejour_reservation_uq"
  ON "clotures_sejour" ("reservation_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "clotures_sejour_tenant_idx"
  ON "clotures_sejour" ("tenant_id", "created_at");--> statement-breakpoint

-- 3. Commandes : journal opérationnel, distinct de `audit_logs` qui garde la
--    trace légale. Sert à l'idempotence (`ref`) et à la vérification d'effet
--    (`etat_avant` / `etat_apres`).
CREATE TABLE IF NOT EXISTS "commandes_ha" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "logement_id" uuid NOT NULL REFERENCES "logements"("id") ON DELETE CASCADE,
  "capacite" text NOT NULL,
  "cible" text NOT NULL,
  "valeur" jsonb,
  "ref" text NOT NULL,
  "acteur" text NOT NULL,
  "profil" text NOT NULL,
  "outcome" text NOT NULL,
  "reason" text NOT NULL DEFAULT '',
  "etat_avant" jsonb,
  "etat_apres" jsonb,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "commandes_ha_outcome_check"
    CHECK ("outcome" IN ('performed', 'refused', 'failed', 'sans_effet'))
);--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "commandes_ha_tenant_ref_uq"
  ON "commandes_ha" ("tenant_id", "ref");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "commandes_ha_logement_idx"
  ON "commandes_ha" ("logement_id", "created_at");--> statement-breakpoint

-- 4. Colonnes sur `logements`.
--    - `checkout_heure` : la borne de fin doit être par logement, pas globale.
--    - `prolongation_politique` / `prolongation_remise_bp` : comment se facture
--      une nuit ajoutée. Paramétrable, défaut `grille_courante`.
ALTER TABLE "logements"
  ADD COLUMN IF NOT EXISTS "checkout_heure" text;--> statement-breakpoint
ALTER TABLE "logements"
  ADD COLUMN IF NOT EXISTS "prolongation_politique" text NOT NULL DEFAULT 'grille_courante';--> statement-breakpoint
ALTER TABLE "logements"
  ADD COLUMN IF NOT EXISTS "prolongation_remise_bp" integer NOT NULL DEFAULT 1000;--> statement-breakpoint

ALTER TABLE "logements"
  DROP CONSTRAINT IF EXISTS "logements_prolongation_politique_check";--> statement-breakpoint
ALTER TABLE "logements"
  ADD CONSTRAINT "logements_prolongation_politique_check"
  CHECK ("prolongation_politique" IN ('grille_courante', 'pleine_nuit', 'degressif'));--> statement-breakpoint
ALTER TABLE "logements"
  DROP CONSTRAINT IF EXISTS "logements_prolongation_remise_check";--> statement-breakpoint
ALTER TABLE "logements"
  ADD CONSTRAINT "logements_prolongation_remise_check"
  CHECK ("prolongation_remise_bp" BETWEEN 0 AND 5000);--> statement-breakpoint

-- 5. `blocages` : savoir QUI a bloqué, pour autoriser trois profils à poser un
--    blocage et à retirer les leurs. Un import OTA garde `acteur_id` à null.
ALTER TABLE "blocages"
  ADD COLUMN IF NOT EXISTS "acteur_id" text;--> statement-breakpoint

-- 6. RLS : isolation par tenant sur les trois nouvelles tables.
ALTER TABLE "droits_ha" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "clotures_sejour" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "commandes_ha" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint

DROP POLICY IF EXISTS droits_ha_isolation ON "droits_ha";--> statement-breakpoint
CREATE POLICY droits_ha_isolation ON "droits_ha"
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint

DROP POLICY IF EXISTS clotures_sejour_isolation ON "clotures_sejour";--> statement-breakpoint
CREATE POLICY clotures_sejour_isolation ON "clotures_sejour"
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);--> statement-breakpoint

DROP POLICY IF EXISTS commandes_ha_isolation ON "commandes_ha";--> statement-breakpoint
CREATE POLICY commandes_ha_isolation ON "commandes_ha"
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
