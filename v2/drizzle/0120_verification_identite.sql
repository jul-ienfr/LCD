-- Spec 006, FR-055 — vérification d'identité du voyageur.
--
-- La vérification s'appuie sur la fiche de police existante : aucune copie de
-- pièce d'identité n'est stockée. L'exploitant contrôle la pièce en présence
-- du voyageur, puis marque la fiche « vérifiée » ou la refuse avec un motif.
-- Les colonnes restent soumises à la purge 6 mois de `fiches_police`.

ALTER TABLE "fiches_police"
  ADD COLUMN IF NOT EXISTS "verification_statut" text NOT NULL DEFAULT 'non_verifiee';--> statement-breakpoint
ALTER TABLE "fiches_police"
  ADD COLUMN IF NOT EXISTS "verifie_le" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "fiches_police"
  ADD COLUMN IF NOT EXISTS "verifie_par" text;--> statement-breakpoint
ALTER TABLE "fiches_police"
  ADD COLUMN IF NOT EXISTS "motif_refus" text;--> statement-breakpoint

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fiches_police_verifie_par_users_id_fk'
  ) THEN
    ALTER TABLE "fiches_police"
      ADD CONSTRAINT "fiches_police_verifie_par_users_id_fk"
      FOREIGN KEY ("verifie_par") REFERENCES "public"."users"("id")
      ON DELETE set null ON UPDATE no action;
  END IF;
END $$;--> statement-breakpoint

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fiches_police_verification_statut_check'
  ) THEN
    ALTER TABLE "fiches_police"
      ADD CONSTRAINT "fiches_police_verification_statut_check"
      CHECK ("verification_statut" IN ('non_verifiee', 'verifiee', 'refusee'));
  END IF;
END $$;--> statement-breakpoint

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fiches_police_verification_coherence_check'
  ) THEN
    ALTER TABLE "fiches_police"
      ADD CONSTRAINT "fiches_police_verification_coherence_check"
      CHECK (
        ("verification_statut" = 'non_verifiee'
          AND "verifie_le" IS NULL
          AND "verifie_par" IS NULL
          AND "motif_refus" IS NULL)
        OR ("verification_statut" = 'verifiee'
          AND "verifie_le" IS NOT NULL
          AND "verifie_par" IS NOT NULL
          AND "motif_refus" IS NULL)
        OR ("verification_statut" = 'refusee'
          AND "verifie_le" IS NOT NULL
          AND "verifie_par" IS NOT NULL
          AND "motif_refus" IS NOT NULL
          AND char_length(btrim("motif_refus")) BETWEEN 3 AND 240)
      );
  END IF;
END $$;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "fiches_police_tenant_verification_idx"
  ON "fiches_police" USING btree ("tenant_id", "verification_statut");--> statement-breakpoint

COMMENT ON COLUMN "fiches_police"."verification_statut" IS
  'FR-055 : non_verifiee, verifiee ou refusee. Aucune copie de pièce n''est conservée.';
