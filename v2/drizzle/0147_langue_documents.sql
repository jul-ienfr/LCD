-- Langue du destinataire pour les e-mails de documents (spec 010).
--
-- `users.langue` porte la préférence du propriétaire/staff, mise à jour quand
-- il change de langue dans l'interface. `factures.langue` fige la langue du
-- client au moment de l'émission, comme `reservations.langue` pour les
-- e-mails voyageur.

ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "langue" text NOT NULL DEFAULT 'fr';--> statement-breakpoint
ALTER TABLE "factures"
  ADD COLUMN IF NOT EXISTS "langue" text NOT NULL DEFAULT 'fr';--> statement-breakpoint
