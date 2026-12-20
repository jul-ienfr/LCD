-- Capacité maximale d'accueil par logement (spec 009, US4).
--
-- Nullable pour les logements existants : une valeur absente ne bloque rien
-- (compatibilité), une valeur renseignée borne toute nouvelle réservation.
-- Le canal et le site lisent la même valeur.

ALTER TABLE "logements"
  ADD COLUMN IF NOT EXISTS "capacite_max" integer;--> statement-breakpoint

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'logements_capacite_max_check'
  ) THEN
    ALTER TABLE "logements"
      ADD CONSTRAINT "logements_capacite_max_check"
      CHECK ("capacite_max" IS NULL OR ("capacite_max" BETWEEN 1 AND 20));
  END IF;
END $$;
