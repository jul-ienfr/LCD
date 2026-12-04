-- Wi-Fi invité : suivi de la clé posée sur la box opérateur.
--
-- `wifi_ssid` / `wifi_password` restent la source du guide voyageur ; ces
-- deux colonnes ajoutent le suivi nécessaire à la rotation : identifiant de
-- la clé chez la box (pour la révoquer) et expiration connue (pour ne pas
-- recréer une clé encore valable). Nullable : une clé saisie à la main n'a ni
-- identifiant ni expiration, et un logement sans box garde `NULL`.
--
-- Aucun backfill : les valeurs existantes restent valables et le guide les
-- affiche comme avant.

ALTER TABLE "logements"
  ADD COLUMN IF NOT EXISTS "wifi_invite_external_id" text;--> statement-breakpoint
ALTER TABLE "logements"
  ADD COLUMN IF NOT EXISTS "wifi_invite_expire_le" timestamptz;
