ALTER TABLE "paiements" ADD COLUMN "fournisseur" text DEFAULT 'manuel' NOT NULL;
--> statement-breakpoint
ALTER TABLE "paiements" ADD COLUMN "crypto_actif" text;
--> statement-breakpoint
ALTER TABLE "paiements" ADD COLUMN "crypto_reseau" text;
--> statement-breakpoint
ALTER TABLE "paiements" ADD COLUMN "crypto_montant" numeric(38, 18);
--> statement-breakpoint
ALTER TABLE "paiements" ADD COLUMN "crypto_taux_eur" numeric(24, 8);
--> statement-breakpoint
ALTER TABLE "paiements" ADD COLUMN "crypto_date_taux" date;
--> statement-breakpoint
ALTER TABLE "paiements" ADD COLUMN "crypto_source_taux" text;
--> statement-breakpoint
ALTER TABLE "paiements" ADD COLUMN "crypto_txid" text;
--> statement-breakpoint
ALTER TABLE "paiements" ADD COLUMN "crypto_adresse" text;
--> statement-breakpoint
ALTER TABLE "paiements" ADD COLUMN "crypto_confirmations" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "paiements" ADD COLUMN "crypto_statut" text;
--> statement-breakpoint
ALTER TABLE "paiements" ADD COLUMN "crypto_frais_reseau_centimes" integer DEFAULT 0 NOT NULL;
