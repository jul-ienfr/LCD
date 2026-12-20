-- Numéro d'enregistrement de location courte durée par logement (spec 011, FR-015).
--
-- La table logements est déjà sous RLS (isolation par tenant inchangée) :
-- aucune nouvelle policy n'est nécessaire. La commune peut exiger le numéro
-- (enregistrement_obligatoire) ; la publication est alors refusée sans numéro
-- valide côté application.

ALTER TABLE "logements"
  ADD COLUMN IF NOT EXISTS "numero_enregistrement" text;--> statement-breakpoint
ALTER TABLE "logements"
  ADD COLUMN IF NOT EXISTS "enregistrement_obligatoire" boolean NOT NULL DEFAULT false;--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'logements_numero_enregistrement_longueur'
  ) THEN
    ALTER TABLE "logements"
      ADD CONSTRAINT "logements_numero_enregistrement_longueur"
      CHECK ("numero_enregistrement" IS NULL OR char_length("numero_enregistrement") <= 64);
  END IF;
END $$;
