ALTER TABLE "cautions" ADD COLUMN "mode_autorisation" text DEFAULT 'standard' NOT NULL;
--> statement-breakpoint
ALTER TABLE "cautions" ADD COLUMN "expire_le" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "cautions" ADD COLUMN "capture_le" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "cautions" ADD COLUMN "renouvelee_le" timestamp with time zone;
