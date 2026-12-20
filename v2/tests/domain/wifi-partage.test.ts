import { describe, expect, it } from "vitest";
import {
  chaineWifiInvitation,
  echapperWifi,
  echapperXml,
  nomFichierProfilWifi,
  profilWifiMobileconfig,
  wifiPartageable,
} from "@/domain/wifi-partage";

/**
 * Partage Wi-Fi : le format `WIFI:` est consommé par les appareils photo
 * Android et iPhone. Un caractère réservé mal échappé casse le scan ; un mot
 * de passe mal échappé en XML casse le profil Apple.
 */

describe("échappement Wi-Fi", () => {
  it("échappe les cinq caractères réservés du format", () => {
    expect(echapperWifi("a;b,c:d\"e\\f")).toBe('a\\;b\\,c\\:d\\"e\\\\f');
  });

  it("laisse un mot de passe ordinaire intact", () => {
    expect(echapperWifi("Vacances2026")).toBe("Vacances2026");
  });
});

describe("chaineWifiInvitation", () => {
  it("produit la chaîne WPA attendue", () => {
    expect(
      chaineWifiInvitation({ ssid: "LCD-Guest-1", password: "Secret-123" }),
    ).toBe("WIFI:T:WPA;S:LCD-Guest-1;P:Secret-123;;");
  });

  it("échappe SSID et mot de passe", () => {
    expect(
      chaineWifiInvitation({ ssid: "Chez;Nous", password: "p:a,ss" }),
    ).toBe("WIFI:T:WPA;S:Chez\\;Nous;P:p\\:a\\,ss;;");
  });

  it("déclare un réseau ouvert sans mot de passe", () => {
    expect(chaineWifiInvitation({ ssid: "LCD", password: "" })).toBe(
      "WIFI:T:nopass;S:LCD;;",
    );
    expect(chaineWifiInvitation({ ssid: "LCD" })).toBe("WIFI:T:nopass;S:LCD;;");
  });

  it("nettoie les espaces autour du SSID et du mot de passe", () => {
    expect(
      chaineWifiInvitation({ ssid: "  Villa  ", password: "  secret  " }),
    ).toBe("WIFI:T:WPA;S:Villa;P:secret;;");
  });
});

describe("profil iPhone", () => {
  const profil = profilWifiMobileconfig({
    ssid: "LCD & Cie",
    password: 'mot"de<pass>',
    identifiant: "fr.lcd.wifi.log-1",
    uuid: "11111111-2222-3333-4444-555555555555",
    nomAffiche: "Villa <Test>",
    organisation: "LCD Parc & Co",
  });

  it("est un plist de configuration Wi-Fi", () => {
    expect(profil).toContain("<key>PayloadType</key><string>Configuration</string>");
    expect(profil).toContain(
      "<key>PayloadType</key><string>com.apple.wifi.managed</string>",
    );
    expect(profil).toContain("<key>EncryptionType</key><string>WPA</string>");
    expect(profil).toContain("<key>AutoJoin</key><true/>");
  });

  it("échappe le XML du SSID, du mot de passe et des noms", () => {
    expect(profil).toContain("<string>LCD &amp; Cie</string>");
    expect(profil).toContain("<string>mot&quot;de&lt;pass&gt;</string>");
    expect(profil).toContain("Villa &lt;Test&gt;");
    expect(profil).toContain("LCD Parc &amp; Co");
  });

  it("reprend le nom affiché quand l'organisation est absente", () => {
    const sansOrganisation = profilWifiMobileconfig({
      ssid: "LCD",
      password: "secret",
      identifiant: "fr.lcd.wifi.log-1",
      uuid: "11111111-2222-3333-4444-555555555555",
      nomAffiche: "Villa Test",
    });
    expect(sansOrganisation).toContain(
      "<key>PayloadOrganization</key><string>Villa Test</string>",
    );
  });

  it("porte l'identifiant et l'UUID fournis", () => {
    expect(profil).toContain("<string>fr.lcd.wifi.log-1</string>");
    expect(profil).toContain(
      "<string>11111111-2222-3333-4444-555555555555</string>",
    );
  });
});

describe("outils", () => {
  it("échappe le XML", () => {
    expect(echapperXml(`<&>"'`)).toBe("&lt;&amp;&gt;&quot;&apos;");
  });

  it("nomme le fichier sans caractère dangereux", () => {
    expect(nomFichierProfilWifi("Villa ÉTÉ/1")).toBe("wifi-Villa-ETE-1.mobileconfig");
    expect(nomFichierProfilWifi("///")).toBe("wifi-logement.mobileconfig");
  });

  it("ne déclare partageable qu'un logement avec SSID et mot de passe", () => {
    expect(wifiPartageable({ wifiSsid: "LCD", wifiPassword: "secret" })).toBe(true);
    expect(wifiPartageable({ wifiSsid: "LCD", wifiPassword: "  " })).toBe(false);
    expect(wifiPartageable({ wifiSsid: "", wifiPassword: "secret" })).toBe(false);
    expect(wifiPartageable({})).toBe(false);
  });
});