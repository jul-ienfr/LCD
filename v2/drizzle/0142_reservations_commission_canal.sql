-- Commission et frais du canal OTA, par réservation (Lot 4).
--
-- Ces montants sont saisis ou importés par canal ; zéro signifie « non connu ».
-- Ils permettent de calculer un CA net par canal sans supposer de taux.

ALTER TABLE "reservations"
  ADD COLUMN IF NOT EXISTS "commission_canal_centimes" integer NOT NULL DEFAULT 0;--> statement-breakpoint
ALTER TABLE "reservations"
  ADD COLUMN IF NOT EXISTS "frais_canal_centimes" integer NOT NULL DEFAULT 0;--> statement-breakpoint
