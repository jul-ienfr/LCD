ALTER TABLE "logements" ADD COLUMN "mode_reservation" text;
--> statement-breakpoint
UPDATE "logements" SET "mode_reservation" = 'demande' WHERE "mode_reservation" IS NULL;
--> statement-breakpoint
ALTER TABLE "logements" ALTER COLUMN "mode_reservation" SET DEFAULT 'instant';
--> statement-breakpoint
ALTER TABLE "logements" ALTER COLUMN "mode_reservation" SET NOT NULL;
