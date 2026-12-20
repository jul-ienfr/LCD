-- Avis externes (spec 009, US7 / M6).
--
-- Un avis peut venir d'une réservation LCD (`source = 'direct'`) ou d'une
-- plateforme, saisi depuis l'extranet de l'hôte. `external_id` assure la
-- déduplication ; la réservation devient facultative pour un avis importé.

ALTER TABLE "avis" ALTER COLUMN "reservation_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "avis" ADD COLUMN IF NOT EXISTS "source" text NOT NULL DEFAULT 'direct';--> statement-breakpoint
ALTER TABLE "avis" ADD COLUMN IF NOT EXISTS "external_id" text;--> statement-breakpoint
ALTER TABLE "avis" ADD COLUMN IF NOT EXISTS "date_externe" date;--> statement-breakpoint
ALTER TABLE "avis" ADD COLUMN IF NOT EXISTS "reponse" text;--> statement-breakpoint
ALTER TABLE "avis" ADD COLUMN IF NOT EXISTS "repond_le" timestamptz;--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "avis_tenant_source_externe_uq"
  ON "avis" ("tenant_id", "source", "external_id")
  WHERE "external_id" IS NOT NULL;--> statement-breakpoint
