-- Ménage : heure réelle de validation et problème déclaré.
--
-- La validation tardive n'est pas refusée : elle est enregistrée avec
-- `fait_le`, puis un problème explicite est conservé pour correction.

ALTER TABLE "menages"
  ADD COLUMN IF NOT EXISTS "fait_le" timestamptz;--> statement-breakpoint
ALTER TABLE "menages"
  ADD COLUMN IF NOT EXISTS "probleme" text;--> statement-breakpoint
