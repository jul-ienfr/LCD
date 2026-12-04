/**
 * Partage du Wi-Fi au voyageur.
 *
 * Deux formats, deux usages :
 *
 *  - la chaîne `WIFI:T:WPA;S:…;P:…;;` est le format standard des QR codes
 *    Wi-Fi. Android (10+) et iPhone (11+) la reconnaissent avec l'appareil
 *    photo et proposent de rejoindre le réseau — c'est le seul geste qui
 *    fonctionne sur les deux systèmes sans application.
 *  - le profil `.mobileconfig` est le format natif d'iPhone : un téléchargement,
 *    puis « Installer » dans Réglages ajoute le réseau. Android n'a pas
 *    d'équivalent ouvert : le QR reste la voie universelle.
 *
 * Domaine pur : aucun accès réseau, aucune lecture de session.
 */

export interface WifiInvitation {
  ssid: string;
  /** Absent ou vide : réseau ouvert (`nopass`). */
  password?: string | null;
}

/**
 * Échappement imposé par le format QR Wi-Fi : `\`, `;`, `,`, `:` et `"` sont
 * réservés. Un mot de passe contenant `;` casserait sinon la chaîne.
 */
export function echapperWifi(valeur: string): string {
  return valeur.replace(/([\\;,:"])/g, "\\$1");
}

/** Chaîne scannable par Android et iPhone. */
export function chaineWifiInvitation({ ssid, password }: WifiInvitation): string {
  const reseau = echapperWifi(ssid.trim());
  const secret = (password ?? "").trim();
  if (!secret) return `WIFI:T:nopass;S:${reseau};;`;
  return `WIFI:T:WPA;S:${reseau};P:${echapperWifi(secret)};;`;
}

export function echapperXml(valeur: string): string {
  return valeur
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export interface ProfilWifi {
  ssid: string;
  password: string;
  /** Identifiant stable du profil (reverse-DNS), ex. `fr.lcd.wifi.<logement>`. */
  identifiant: string;
  /** UUID du profil, fourni par l'appelant (un par téléchargement). */
  uuid: string;
  nomAffiche: string;
  organisation?: string;
}

/**
 * Profil de configuration Apple (`application/x-apple-aspen-config`).
 * Non signé : iOS affiche un avertissement « Non signé » et demande
 * confirmation, ce qui est acceptable pour un réseau privé de location.
 */
export function profilWifiMobileconfig(profil: ProfilWifi): string {
  const nom = echapperXml(profil.nomAffiche);
  const ssid = echapperXml(profil.ssid);
  const motDePasse = echapperXml(profil.password);
  const identifiant = echapperXml(profil.identifiant);
  const uuid = echapperXml(profil.uuid);
  const organisation = echapperXml(profil.organisation ?? profil.nomAffiche);

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>PayloadContent</key>
  <array>
    <dict>
      <key>AutoJoin</key><true/>
      <key>EncryptionType</key><string>WPA</string>
      <key>HIDDEN_NETWORK</key><false/>
      <key>Password</key><string>${motDePasse}</string>
      <key>PayloadDescription</key><string>Réseau Wi-Fi du logement</string>
      <key>PayloadDisplayName</key><string>Wi-Fi ${nom}</string>
      <key>PayloadIdentifier</key><string>${identifiant}.wifi</string>
      <key>PayloadType</key><string>com.apple.wifi.managed</string>
      <key>PayloadUUID</key><string>${uuid}</string>
      <key>PayloadVersion</key><integer>1</integer>
      <key>ProxyType</key><string>None</string>
      <key>SSID_STR</key><string>${ssid}</string>
    </dict>
  </array>
  <key>PayloadDescription</key><string>Ajoute le Wi-Fi « ${ssid} » à cet iPhone.</string>
  <key>PayloadDisplayName</key><string>Wi-Fi ${nom}</string>
  <key>PayloadIdentifier</key><string>${identifiant}</string>
  <key>PayloadOrganization</key><string>${organisation}</string>
  <key>PayloadRemovalDisallowed</key><false/>
  <key>PayloadType</key><string>Configuration</string>
  <key>PayloadUUID</key><string>${uuid}</string>
  <key>PayloadVersion</key><integer>1</integer>
</dict>
</plist>
`;
}

/** Nom de fichier sûr pour Content-Disposition. */
export function nomFichierProfilWifi(code: string): string {
  const base = code
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return `wifi-${base || "logement"}.mobileconfig`;
}

/** Vrai quand le logement a de quoi construire un partage Wi-Fi. */
export function wifiPartageable(logement: {
  wifiSsid?: string | null;
  wifiPassword?: string | null;
}): boolean {
  return Boolean(logement.wifiSsid?.trim() && logement.wifiPassword?.trim());
}