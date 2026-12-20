-- Rappel d'avis à J+7 (spec 009, US7 / T150).
--
-- L'invitation J+1 reste unique par réservation ; le rappel J+7 la réutilise.
-- Cette colonne garantit qu'un même séjour ne reçoit qu'un rappel.

ALTER TABLE "avis_voyageur"
  ADD COLUMN IF NOT EXISTS "rappel_envoye_le" timestamptz;--> statement-breakpoint
