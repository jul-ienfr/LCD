-- Wi-Fi principal de la box : SSID et clé par logement.
--
-- Distinct de `wifi_ssid` / `wifi_password` (réseau invité montré au
-- voyageur) : ce réseau est celui du propriétaire. LCD le stocke pour le
-- staff, permet de le changer sur la box, et s'en sert comme source des
-- identifiants d'administration par défaut (Livebox : 8 premiers caractères
-- de la clé d'étiquette).
--
-- Nullable et sans backfill : un logement dont le réseau principal n'est pas
-- encore renseigné garde `NULL`, et le guide voyageur n'est pas affecté.

ALTER TABLE "logements"
  ADD COLUMN IF NOT EXISTS "wifi_principal_ssid" text;--> statement-breakpoint
ALTER TABLE "logements"
  ADD COLUMN IF NOT EXISTS "wifi_principal_password" text;
