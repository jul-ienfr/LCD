-- Spec 006, FR-051 — une zone opérationnelle appartient au même tenant que
-- le logement auquel elle est affectée. La FK historique ne porte que sur
-- l'identifiant de zone : ce garde-fou ferme le contournement inter-tenant.

UPDATE "logements" l
SET "zone_id" = NULL,
    "updated_at" = now()
WHERE l."zone_id" IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM "zones_operationnelles" z
    WHERE z."id" = l."zone_id"
      AND z."tenant_id" = l."tenant_id"
  );--> statement-breakpoint

CREATE OR REPLACE FUNCTION verifier_zone_logement_meme_tenant()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM zones_operationnelles z
    WHERE z.id = NEW.zone_id
      AND z.tenant_id = NEW.tenant_id
  ) THEN
    RAISE EXCEPTION 'La zone % n''appartient pas au tenant du logement.', NEW.zone_id
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint

DROP TRIGGER IF EXISTS "logements_zone_meme_tenant" ON "logements";--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "logements_zone_meme_tenant"
AFTER INSERT OR UPDATE OF "zone_id" ON "logements"
DEFERRABLE INITIALLY IMMEDIATE
FOR EACH ROW
WHEN (NEW."zone_id" IS NOT NULL)
EXECUTE FUNCTION verifier_zone_logement_meme_tenant();--> statement-breakpoint

REVOKE ALL ON FUNCTION verifier_zone_logement_meme_tenant() FROM public;
