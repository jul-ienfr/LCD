-- Langue du voyageur à la création de la demande (spec 010, e-mails localisés).
--
-- Défaut « fr » pour les réservations existantes et les imports OTA, qui ne
-- portent pas de préférence de langue.

ALTER TABLE "reservations"
  ADD COLUMN IF NOT EXISTS "langue" text NOT NULL DEFAULT 'fr';--> statement-breakpoint
