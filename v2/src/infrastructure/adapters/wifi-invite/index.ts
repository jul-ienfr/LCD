/**
 * Fabrique du port Wi-Fi invité, indexée par logement.
 *
 * La configuration vient de `WIFI_BOX_CONFIG` (JSON, jamais en base ni dans le
 * dépôt) : chaque logement pointe sa box et son opérateur. Sans entrée pour un
 * logement, `pourLogement()` rend `null` : le guide conserve la clé saisie à
 * la main, et rien ne bloque l'arrivée.
 *
 * Exemple (les secrets réels restent dans l'environnement) :
 * ```json
 * {
 *   "log1": {
 *     "operateur": "free",
 *     "baseUrl": "http://mafreebox.freebox.fr",
 *     "appId": "fr.lcd.log1",
 *     "appToken": "…",
 *     "ssidInvite": "LCD-Guest-log1"
 *   }
 * }
 * ```
 */
import type { WifiInvitePort } from "@/application/ports/wifi-invite";
import { OPERATEURS_WIFI, type ConfigBoxWifi } from "@/application/ports/wifi-invite";
import { creerWifiBouygues } from "./bouygues";
import { creerWifiFreebox } from "./freebox";
import { creerWifiLivebox } from "./livebox";
import { creerWifiSfr } from "./sfr";

export interface EntreeWifiBox extends ConfigBoxWifi {
  /** Base API spécifique ; défaut déduit de `baseUrl`. */
  apiBase?: string;
}

export interface OptionsPourLogement {
  /**
   * Clé Wi-Fi principale enregistrée dans LCD pour ce logement. Sert de repli
   * aux identifiants d'administration par défaut (Livebox) quand la config
   * n'en fournit pas. La config explicite reste prioritaire.
   */
  cleWifiPrincipale?: string;
}

export interface FabriqueWifiInvite {
  /** Port configuré pour ce logement, ou `null` (repli manuel). */
  pourLogement(
    logementId: string,
    options?: OptionsPourLogement,
  ): WifiInvitePort | null;
}

function parserConfig(valeur?: string): Record<string, EntreeWifiBox> {
  if (!valeur?.trim()) return {};
  let brut: unknown;
  try {
    brut = JSON.parse(valeur);
  } catch {
    throw new Error("WIFI_BOX_CONFIG n’est pas un JSON valide.");
  }
  if (typeof brut !== "object" || brut === null || Array.isArray(brut)) {
    throw new Error("WIFI_BOX_CONFIG doit être un objet indexé par logement.");
  }
  return brut as Record<string, EntreeWifiBox>;
}

export function creerFabriqueWifiInvite(
  valeurConfig?: string,
  fetchImpl?: typeof fetch,
): FabriqueWifiInvite {
  let config: Record<string, EntreeWifiBox> | null = null;

  function charger(): Record<string, EntreeWifiBox> {
    config ??= parserConfig(valeurConfig);
    return config;
  }

  return {
    pourLogement(
      logementId: string,
      options?: OptionsPourLogement,
    ): WifiInvitePort | null {
      const base = charger()[logementId];
      if (!base?.baseUrl) return null;
      const entree: EntreeWifiBox = {
        ...base,
        cleWifiPrincipale:
          base.cleWifiPrincipale ?? options?.cleWifiPrincipale,
      };
      if (!OPERATEURS_WIFI.includes(entree.operateur)) {
        throw new Error(
          `WIFI_BOX_CONFIG : opérateur inconnu pour ${logementId} « ${String(entree.operateur)} ».`,
        );
      }
      switch (entree.operateur) {
        case "free":
          return creerWifiFreebox({ ...entree, fetchImpl });
        case "orange":
          return creerWifiLivebox({ ...entree, fetchImpl });
        case "sfr":
          return creerWifiSfr({ ...entree, fetchImpl });
        case "bouygues":
          return creerWifiBouygues({ ...entree, fetchImpl });
        default:
          throw new Error(
            `WIFI_BOX_CONFIG : opérateur non géré pour ${logementId} « ${String(entree.operateur)} ».`,
          );
      }
    },
  };
}
