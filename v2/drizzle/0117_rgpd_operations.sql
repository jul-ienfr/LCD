-- Spec 006, FR-053 — dépenses, pointages et validations : minimisation,
-- rétention configurable par tenant et purge planifiée.
--
-- Les durées viennent du registre RGPD (`rgpd_registres.entrees`) avec la
-- valeur transmise par l'application comme repli. Elles sont bornées à
-- 1–120 mois. Toutes les lectures/écritures traversent des fonctions
-- SECURITY DEFINER : les tables métier restent isolées par RLS.

-- Minimisation : `cree_par` conserve un identifiant interne, jamais une
-- adresse e-mail. Les anciennes valeurs sont reliées au compte du même tenant
-- quand c'est possible ; une adresse devenue orpheline est supprimée.
UPDATE "depenses" d
SET "cree_par" = u."id"
FROM "users" u
WHERE d."tenant_id" = u."tenant_id"
  AND lower(d."cree_par") = lower(u."email");--> statement-breakpoint
UPDATE "depenses"
SET "cree_par" = NULL
WHERE "cree_par" LIKE '%@%';--> statement-breakpoint

-- Un justificatif indisponible est retardé sans bloquer les dépenses
-- suivantes : les lignes jamais tentées passent avant les échecs récents.
ALTER TABLE "depenses"
  ADD COLUMN IF NOT EXISTS "justificatif_rgpd_dernier_echec_le" timestamp with time zone;--> statement-breakpoint

ALTER TABLE "missions"
  ADD COLUMN IF NOT EXISTS "preuve_rgpd_purgee_le" timestamp with time zone;--> statement-breakpoint

-- Agrégat non personnel conservé après purge de l'historique : le score de
-- qualité continue de distinguer une validation d'un premier coup d'une
-- validation obtenue après au moins un refus.
ALTER TABLE "missions"
  ADD COLUMN IF NOT EXISTS "preuve_refus_historique" boolean NOT NULL DEFAULT false;--> statement-breakpoint
UPDATE "missions" m
SET "preuve_refus_historique" = true
WHERE EXISTS (
  SELECT 1
  FROM "preuves_intervention_transitions" t
  WHERE t."tenant_id" = m."tenant_id"
    AND t."mission_id" = m."id"
    AND t."vers" = 'refusee'
);--> statement-breakpoint

-- Le statut de preuve reste une information opérationnelle (score,
-- historique de mission). Seuls le motif, les dates et l'identifiant du
-- validateur sont effacés. Le marqueur lève les contraintes de cohérence
-- pendant la durée où ces champs sont volontairement absents.
ALTER TABLE "missions"
  DROP CONSTRAINT IF EXISTS "missions_preuve_soumission_check";--> statement-breakpoint
ALTER TABLE "missions"
  ADD CONSTRAINT "missions_preuve_soumission_check" CHECK (
    "preuve_statut" = 'a_soumettre'
    OR "preuve_soumise_le" IS NOT NULL
    OR "preuve_rgpd_purgee_le" IS NOT NULL
  );--> statement-breakpoint
ALTER TABLE "missions"
  DROP CONSTRAINT IF EXISTS "missions_preuve_refus_check";--> statement-breakpoint
ALTER TABLE "missions"
  ADD CONSTRAINT "missions_preuve_refus_check" CHECK (
    "preuve_statut" <> 'refusee'
    OR ("preuve_motif_refus" IS NOT NULL AND length("preuve_motif_refus") >= 10)
    OR "preuve_rgpd_purgee_le" IS NOT NULL
  );--> statement-breakpoint
ALTER TABLE "missions"
  DROP CONSTRAINT IF EXISTS "missions_preuve_validation_check";--> statement-breakpoint
ALTER TABLE "missions"
  ADD CONSTRAINT "missions_preuve_validation_check" CHECK (
    "preuve_statut" <> 'validee'
    OR ("preuve_validee_le" IS NOT NULL AND "preuve_validee_par" IS NOT NULL)
    OR "preuve_rgpd_purgee_le" IS NOT NULL
  );--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "depenses_date_rgpd_idx"
  ON "depenses" USING btree ("date_depense");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "missions_date_rgpd_idx"
  ON "missions" USING btree ("date");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "preuves_transitions_created_at_rgpd_idx"
  ON "preuves_intervention_transitions" USING btree ("created_at");--> statement-breakpoint

-- Durée effective d'un traitement pour un tenant. Une entrée absente,
-- partielle ou invalide retombe sur le défaut applicatif ; la valeur reste
-- bornée même si le JSON a été écrit hors de l'interface.
CREATE OR REPLACE FUNCTION duree_retention_rgpd(
  p_tenant_id uuid,
  p_code text,
  p_defaut_mois integer
)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT greatest(1, least(120, coalesce(max(
    CASE
      WHEN (entrees -> p_code ->> 'dureeMois') ~ '^[0-9]{1,3}$'
        THEN (entrees -> p_code ->> 'dureeMois')::integer
    END
  ), p_defaut_mois, 36)))
  FROM rgpd_registres
  WHERE tenant_id = p_tenant_id;
$$;--> statement-breakpoint

-- Sélection bornée : l'application supprime d'abord les fichiers externes,
-- puis rappelle la purge SQL avec les identifiants effectivement nettoyés.
-- La clé du justificatif reste donc en base tant que le fichier existe.
-- Les échecs récents sont mis en queue derrière les lignes jamais tentées.
CREATE OR REPLACE FUNCTION lister_depenses_rgpd_expirees(
  p_retention_mois integer,
  p_limite integer DEFAULT 200
)
RETURNS TABLE (
  id uuid,
  tenant_id uuid,
  justificatif_cle text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT d.id, d.tenant_id, d.justificatif_cle
  FROM depenses d
  WHERE d.date_depense < (
    current_date - make_interval(months => duree_retention_rgpd(
      d.tenant_id, 'depenses', greatest(1, p_retention_mois)
    ))
  )::date
  ORDER BY d.justificatif_rgpd_dernier_echec_le NULLS FIRST,
           d.date_depense, d.id
  LIMIT greatest(1, least(p_limite, 1000));
$$;--> statement-breakpoint

CREATE OR REPLACE FUNCTION marquer_echec_purge_depense_rgpd(p_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  marquees integer;
BEGIN
  UPDATE depenses d
  SET justificatif_rgpd_dernier_echec_le = now()
  WHERE d.id = p_id
    AND d.justificatif_cle IS NOT NULL;
  GET DIAGNOSTICS marquees = ROW_COUNT;
  RETURN marquees;
END;
$$;--> statement-breakpoint

-- La sélection expirée est le point d'autorisation de la purge. Une fois le
-- fichier effacé, la ligne doit partir même si le registre change entre les
-- deux appels : cela évite une dépense active sans justificatif.
CREATE OR REPLACE FUNCTION purger_depenses_rgpd(p_ids jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  supprimees integer;
BEGIN
  IF jsonb_typeof(p_ids) <> 'array' THEN
    RAISE EXCEPTION 'Les identifiants de dépenses doivent être un tableau JSON.';
  END IF;
  IF jsonb_array_length(p_ids) > 1000 THEN
    RAISE EXCEPTION 'Une purge de dépenses est limitée à 1000 lignes.';
  END IF;

  DELETE FROM depenses d
  WHERE d.id IN (
    SELECT valeur::uuid FROM jsonb_array_elements_text(p_ids) AS valeur
  );
  GET DIAGNOSTICS supprimees = ROW_COUNT;
  RETURN supprimees;
END;
$$;--> statement-breakpoint

-- Pointage : la mission et son affectation restent nécessaires à
-- l'exploitation ; seules les données de temps sont effacées. Une nouvelle
-- activité de pointage reporte la rétention grâce aux horodatages réels.
CREATE OR REPLACE FUNCTION purger_pointages_rgpd(
  p_retention_mois integer,
  p_limite integer DEFAULT 200
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  supprimees integer;
BEGIN
  WITH missions_a_purger AS (
    SELECT m.id
    FROM missions m
    WHERE m.date < (
      current_date - make_interval(months => duree_retention_rgpd(
        m.tenant_id, 'pointages', greatest(1, p_retention_mois)
      ))
    )::date
      AND (
        m.debut_reel IS NULL
        AND m.fin_reelle IS NULL
        AND m.debut_reel_recu_le IS NULL
        AND m.fin_reelle_recu_le IS NULL
        OR greatest(m.debut_reel, m.fin_reelle, m.debut_reel_recu_le, m.fin_reelle_recu_le)
          < now() - make_interval(months => duree_retention_rgpd(
            m.tenant_id, 'pointages', greatest(1, p_retention_mois)
          ))
      )
      AND (
        m.duree_prevue_minutes IS NOT NULL
        OR m.debut_reel IS NOT NULL
        OR m.fin_reelle IS NOT NULL
        OR m.debut_reel_source IS NOT NULL
        OR m.fin_reelle_source IS NOT NULL
        OR m.debut_reel_recu_le IS NOT NULL
        OR m.fin_reelle_recu_le IS NOT NULL
      )
    ORDER BY m.date, m.id
    LIMIT greatest(1, least(p_limite, 1000))
    FOR UPDATE
  )
  UPDATE missions m
  SET duree_prevue_minutes = NULL,
      debut_reel = NULL,
      fin_reelle = NULL,
      debut_reel_source = NULL,
      fin_reelle_source = NULL,
      debut_reel_recu_le = NULL,
      fin_reelle_recu_le = NULL,
      updated_at = now()
  FROM missions_a_purger c
  WHERE m.id = c.id;
  GET DIAGNOSTICS supprimees = ROW_COUNT;
  RETURN supprimees;
END;
$$;--> statement-breakpoint

-- Validation : efface les données personnelles et tout l'historique des
-- passages, mais conserve le statut final pour ne pas fausser les scores.
-- Le marqueur rend la purge idempotente. Une nouvelle soumission efface ce
-- marqueur et repart avec sa propre rétention.
CREATE OR REPLACE FUNCTION purger_validations_rgpd(
  p_retention_mois integer,
  p_limite integer DEFAULT 200
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  supprimees integer;
  transitions_supprimees integer;
BEGIN
  WITH missions_a_purger AS (
    SELECT m.id, m.tenant_id
    FROM missions m
    WHERE m.preuve_statut <> 'a_soumettre'
      AND m.preuve_rgpd_purgee_le IS NULL
      AND m.date < (
        current_date - make_interval(months => duree_retention_rgpd(
          m.tenant_id, 'validations', greatest(1, p_retention_mois)
        ))
      )::date
      AND greatest(m.preuve_soumise_le, m.preuve_validee_le, m.updated_at)
        < now() - make_interval(months => duree_retention_rgpd(
          m.tenant_id, 'validations', greatest(1, p_retention_mois)
        ))
      AND (
        m.preuve_motif_refus IS NOT NULL
        OR m.preuve_soumise_le IS NOT NULL
        OR m.preuve_validee_le IS NOT NULL
        OR m.preuve_validee_par IS NOT NULL
        OR EXISTS (
          SELECT 1 FROM preuves_intervention_transitions t
          WHERE t.tenant_id = m.tenant_id AND t.mission_id = m.id
        )
      )
    ORDER BY m.date, m.id
    LIMIT greatest(1, least(p_limite, 1000))
    FOR UPDATE
  ), missions_mises_a_jour AS (
    UPDATE missions m
    SET preuve_motif_refus = NULL,
        -- Une preuve encore « soumise » doit pouvoir être validée/refusée :
        -- son horodatage de soumission reste jusqu'à la décision finale.
        preuve_soumise_le = CASE
          WHEN m.preuve_statut = 'soumise' THEN m.preuve_soumise_le
          ELSE NULL
        END,
        preuve_validee_le = NULL,
        preuve_validee_par = NULL,
        preuve_rgpd_purgee_le = now(),
        updated_at = now()
    FROM missions_a_purger c
    WHERE m.id = c.id AND m.tenant_id = c.tenant_id
    RETURNING m.id, m.tenant_id
  ), transitions_a_supprimer AS (
    DELETE FROM preuves_intervention_transitions t
    USING missions_mises_a_jour m
    WHERE t.tenant_id = m.tenant_id AND t.mission_id = m.id
    RETURNING t.id
  )
  SELECT
    (SELECT count(*) FROM missions_mises_a_jour),
    (SELECT count(*) FROM transitions_a_supprimer)
  INTO supprimees, transitions_supprimees;

  RETURN supprimees;
END;
$$;--> statement-breakpoint

REVOKE ALL ON FUNCTION duree_retention_rgpd(uuid, text, integer) FROM public;--> statement-breakpoint
REVOKE ALL ON FUNCTION lister_depenses_rgpd_expirees(integer, integer) FROM public;--> statement-breakpoint
REVOKE ALL ON FUNCTION marquer_echec_purge_depense_rgpd(uuid) FROM public;--> statement-breakpoint
REVOKE ALL ON FUNCTION purger_depenses_rgpd(jsonb) FROM public;--> statement-breakpoint
REVOKE ALL ON FUNCTION purger_pointages_rgpd(integer, integer) FROM public;--> statement-breakpoint
REVOKE ALL ON FUNCTION purger_validations_rgpd(integer, integer) FROM public;--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lcd_app') THEN
    GRANT EXECUTE ON FUNCTION duree_retention_rgpd(uuid, text, integer) TO lcd_app;
    GRANT EXECUTE ON FUNCTION lister_depenses_rgpd_expirees(integer, integer) TO lcd_app;
    GRANT EXECUTE ON FUNCTION marquer_echec_purge_depense_rgpd(uuid) TO lcd_app;
    GRANT EXECUTE ON FUNCTION purger_depenses_rgpd(jsonb) TO lcd_app;
    GRANT EXECUTE ON FUNCTION purger_pointages_rgpd(integer, integer) TO lcd_app;
    GRANT EXECUTE ON FUNCTION purger_validations_rgpd(integer, integer) TO lcd_app;
  END IF;
END $$;
