-- Spec 008 — écran LCD : dernier état CONNU d'une cible HA (T026-T028).
--
-- Ce que cette table contient : ce que la box a poussé, et quand. Ce qu'elle
-- ne contient pas : une vérité. Le logement est pilotable depuis HA
-- directement (bouton mural, scène, automatisation), donc un état en base est
-- toujours en retard de quelques secondes au mieux.
--
-- Deux conséquences de conception :
--
--   1. `pousse_le` est la donnée la plus importante. Un écran qui affiche
--      « 21 °C » sans dire « il y a 4 minutes » ment par omission.
--   2. Aucun état n'est jamais LA source pour une décision. La fenêtre du
--      séjour et les droits ne lisent PAS cette table : elles se recalculent
--      depuis `reservations` et `droits_ha` (`domain/ha/fenetre.ts`).
--
-- Une ligne par (logement, cible) : le dernier écrase le précédent. L'historique
-- des gestes est dans `commandes_ha` et `audit_logs`, pas ici.

CREATE TABLE IF NOT EXISTS "etats_ha" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id") ON DELETE CASCADE,
  "logement_id" uuid NOT NULL REFERENCES "logements"("id") ON DELETE CASCADE,
  -- Nom logique (`clim_salon`), jamais un entity_id.
  "cible" text NOT NULL,
  "capacite" text NOT NULL,
  "valeur" jsonb,
  -- Instant où la BOX a constaté l'état, pas celui où LCD l'a reçu : un
  -- webhook en retard ne doit pas rajeunir un état.
  "constate_le" timestamptz NOT NULL,
  "pousse_le" timestamptz NOT NULL DEFAULT now(),
  "source" text NOT NULL DEFAULT 'webhook',
  CONSTRAINT "etats_ha_unique"
    UNIQUE ("tenant_id", "logement_id", "cible")
);

CREATE INDEX IF NOT EXISTS "etats_ha_tenant_logement_idx"
  ON "etats_ha" ("tenant_id", "logement_id");

-- RLS : même politique que les trois autres tables de la spec 008.
ALTER TABLE "etats_ha" ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS etats_ha_isolation ON "etats_ha";
CREATE POLICY etats_ha_isolation ON "etats_ha"
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
