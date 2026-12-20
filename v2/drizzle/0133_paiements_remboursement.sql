ALTER TABLE "paiements" ADD COLUMN "type" text;
--> statement-breakpoint
UPDATE "paiements" SET "type" = 'paiement' WHERE "type" IS NULL;
--> statement-breakpoint
ALTER TABLE "paiements" ALTER COLUMN "type" SET DEFAULT 'paiement';
--> statement-breakpoint
ALTER TABLE "paiements" ALTER COLUMN "type" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "paiements" ADD COLUMN "rembourse_de" uuid;
--> statement-breakpoint
ALTER TABLE "paiements" ADD CONSTRAINT "paiements_rembourse_de_fk" FOREIGN KEY ("rembourse_de") REFERENCES "paiements"("id") ON DELETE SET NULL;
--> statement-breakpoint
ALTER TABLE "paiements" ADD COLUMN "motif" text;
--> statement-breakpoint
CREATE INDEX "paiements_tenant_rembourse_de_idx" ON "paiements" ("tenant_id", "rembourse_de");
