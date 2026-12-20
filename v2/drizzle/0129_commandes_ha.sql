-- Agent local — commandes Home Assistant (2026-12).
--
-- La même file `commandes_locales` transporte désormais les lectures d'état
-- et les commandes HA : LCD (hébergé dehors) ne joint plus la box HA
-- directement quand un agent est appairé. L'agent exécute en LAN via
-- l'intégration LCD de la box, puis rend le résultat.
--
-- Les commandes HA sont volontairement à durée courte (60 s côté code) :
-- une ouverture de porte ou un changement de clim décidé pour maintenant ne
-- doit pas s'exécuter dix minutes plus tard si l'agent revient en ligne.

ALTER TABLE "commandes_locales"
  DROP CONSTRAINT IF EXISTS "commandes_locales_type_check";--> statement-breakpoint

ALTER TABLE "commandes_locales"
  ADD CONSTRAINT "commandes_locales_type_check"
  CHECK ("type" IN (
    'wifi_invite_creer',
    'wifi_principal_changer',
    'ha_lire',
    'ha_commander'
  ));--> statement-breakpoint

-- Purge des commandes HA terminales : les lectures d'affichage sont
-- nombreuses et n'ont pas à s'accumuler. Le prédicat de purge est couvert.
CREATE INDEX IF NOT EXISTS "commandes_locales_purge_idx"
  ON "commandes_locales" ("site_id", "type", "statut", "termine_le");
