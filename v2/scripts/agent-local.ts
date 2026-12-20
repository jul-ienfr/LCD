/**
 * Agent local de l'appartement — script autonome.
 *
 * LCD est hébergé hors de l'appartement ; cet agent, exécuté dans
 * l'appartement (box Home Assistant, mini-PC, Raspberry Pi…), interroge LCD
 * en SORTANT et exécute les commandes Wi-Fi sur le LAN :
 *
 *   - HTTPS public : LCD_URL=https://lcd.example.fr
 *   - WireGuard    : LCD_URL=http://10.10.0.1:3000 (adresse du pair LCD)
 *
 * Aucun port entrant n'est ouvert. Les identifiants des box opérateurs
 * restent ICI, dans WIFI_BOX_CONFIG, jamais envoyés à LCD.
 *
 * Lancement :
 *   LCD_URL=https://… LCD_AGENT_TOKEN=lcd_agent_… \
 *   WIFI_BOX_CONFIG='{"log1":{…}}' npx tsx scripts/agent-local.ts
 *
 * Variables :
 *   LCD_URL            base de LCD (obligatoire)
 *   LCD_AGENT_TOKEN    jeton du site, affiché une fois dans /hote/portes
 *   WIFI_BOX_CONFIG    même format que le serveur, indexé par code logement
 *   AGENT_NOM          identifiant libre (défaut : hôte + pid)
 *   AGENT_INTERVALLE_MS  intervalle de scrutation (défaut 5000)
 *   AGENT_VERSION      version affichée dans LCD (défaut : package)
 */
import { hostname } from "node:os";
import {
  exigerPayloadHaCommander,
  exigerPayloadHaLire,
  exigerPayloadWifiInvite,
  type PayloadWifiPrincipal,
} from "@/domain/agent-local";
import { ErreurMetier } from "@/domain/erreurs";
import {
  creerFabriqueWifiInvite,
  type FabriqueWifiInvite,
} from "@/infrastructure/adapters/wifi-invite";
import { creerPortHa } from "@/infrastructure/adapters/ha-box";
import { aWifiPrincipal } from "@/application/ports/wifi-invite";
import { GererWifiInvite } from "@/application/use-cases/gerer-wifi-invite";

interface CommandeRecue {
  ref: string;
  type:
    | "wifi_invite_creer"
    | "wifi_principal_changer"
    | "ha_lire"
    | "ha_commander";
  payload: Record<string, unknown>;
  expireLe: string;
}

const LCD_URL = (process.env.LCD_URL ?? "").replace(/\/$/u, "");
const JETON = process.env.LCD_AGENT_TOKEN ?? "";
const CONFIG_WIFI = process.env.WIFI_BOX_CONFIG ?? "";
const CONFIG_HA = process.env.BOX_RUNTIME_CONFIG ?? "";
const NOM = (process.env.AGENT_NOM ?? `${hostname()}-${process.pid}`).slice(0, 80);
const INTERVALLE = Math.max(
  1_000,
  Number(process.env.AGENT_INTERVALLE_MS ?? 5_000) || 5_000,
);
const VERSION = (process.env.AGENT_VERSION ?? "agent-local-1").slice(0, 80);

if (!LCD_URL || !JETON) {
  console.error(
    "Configuration manquante : LCD_URL et LCD_AGENT_TOKEN sont obligatoires.",
  );
  process.exit(2);
}

const fabrique: FabriqueWifiInvite = creerFabriqueWifiInvite(CONFIG_WIFI);
const portHa = CONFIG_HA ? creerPortHa(CONFIG_HA) : null;
const arret = new AbortController();

function journal(message: string, extra?: Record<string, unknown>): void {
  const ligne = {
    quand: new Date().toISOString(),
    agent: NOM,
    message,
    ...extra,
  };
  console.log(JSON.stringify(ligne));
}

async function http(
  chemin: string,
  corps: unknown,
): Promise<{ statut: number; corps: unknown }> {
  const reponse = await fetch(`${LCD_URL}${chemin}`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${JETON}`,
      "content-type": "application/json",
      accept: "application/json",
    },
    body: JSON.stringify(corps),
    signal: AbortSignal.any([
      // Doit dépasser le long-poll (attenteMs) : un abandon client après
      // réclamation laisserait la commande sous bail deux minutes.
      AbortSignal.timeout(35_000),
      arret.signal,
    ]),
  });
  const texte = await reponse.text();
  let corpsReponse: unknown = null;
  try {
    corpsReponse = texte ? JSON.parse(texte) : null;
  } catch {
    corpsReponse = null;
  }
  return { statut: reponse.status, corps: corpsReponse };
}

async function executer(commande: CommandeRecue): Promise<{
  statut: "reussie" | "echec";
  resultat?: unknown;
  erreur?: string;
}> {
  if (commande.type === "wifi_invite_creer") {
    const payload = exigerPayloadWifiInvite(commande.payload);
    const box = fabrique.pourLogement(payload.logementCode);
    if (!box) {
      throw new ErreurMetier(
        "WIFI_BOX_ABSENTE",
        `Aucune box configurée pour ${payload.logementCode} sur cet agent.`,
      );
    }
    const resultat = await new GererWifiInvite(box).executer({
      logementId: payload.logementCode,
      depart: payload.depart,
      dureeHeures: payload.dureeHeures,
      libelle: payload.libelle,
      ssidActuel: payload.ssidActuel,
      cleActuelle: payload.cleActuelle,
      expireActuelle: payload.expireActuelle,
      externalIdActuel: payload.externalIdActuel,
      maxAppareils: payload.maxAppareils,
    });
    return { statut: "reussie", resultat };
  }

  if (commande.type === "wifi_principal_changer") {
    const payload = commande.payload as unknown as PayloadWifiPrincipal;
    const box = fabrique.pourLogement(payload.logementCode, {
      cleWifiPrincipale: payload.cleWifiPrincipale,
    });
    if (!box || !aWifiPrincipal(box)) {
      throw new ErreurMetier(
        "WIFI_PRINCIPAL_INDISPONIBLE",
        "Cette box ne permet pas de changer le réseau principal.",
      );
    }
    const applique = await box.changerReseauPrincipal({
      ssid: payload.ssid,
      cle: payload.cle,
    });
    return { statut: "reussie", resultat: applique };
  }

  if (commande.type === "ha_lire") {
    if (!portHa) {
      throw new ErreurMetier(
        "COMMANDE_INVALIDE",
        "Home Assistant non configuré sur cet agent (BOX_RUNTIME_CONFIG).",
      );
    }
    const payload = exigerPayloadHaLire(commande.payload);
    const etats = await portHa.lire(payload.boxId, payload.entites);
    return { statut: "reussie", resultat: { etats } };
  }

  if (commande.type === "ha_commander") {
    if (!portHa) {
      throw new ErreurMetier(
        "COMMANDE_INVALIDE",
        "Home Assistant non configuré sur cet agent (BOX_RUNTIME_CONFIG).",
      );
    }
    const payload = exigerPayloadHaCommander(commande.payload);
    await portHa.commander({
      boxId: payload.boxId,
      domaine: payload.domaine,
      service: payload.service,
      cible: payload.cible,
      valeur: payload.valeur,
      attribut: payload.attribut,
      confirme: payload.confirme,
    });
    return { statut: "reussie", resultat: { ok: true } };
  }

  throw new ErreurMetier(
    "COMMANDE_INCONNUE",
    `Type de commande inconnu : ${String((commande as { type?: string }).type)}`,
  );
}

function messageErreur(erreur: unknown): string {
  return (erreur instanceof Error ? erreur.message : String(erreur)).slice(
    0,
    2000,
  );
}

let tourne = true;

async function boucle(): Promise<void> {
  while (tourne) {
    try {
      const { statut, corps } = await http("/api/agent/commandes", {
        agent: NOM,
        version: VERSION,
        limite: 5,
        // Long-poll : la commande part en moins d'une seconde après son
        // enfilement, sans scrutation serrée.
        attenteMs: 20_000,
      });
      if (statut === 401) {
        journal("Jeton refusé par LCD : vérifiez /hote/portes.");
      } else if (statut !== 200) {
        journal("LCD a refusé la réclamation.", { statut });
      } else {
        const commandes = (
          corps as { commandes?: CommandeRecue[] } | null
        )?.commandes ?? [];
        for (const commande of commandes) {
          journal("Commande reçue", {
            ref: commande.ref,
            type: commande.type,
          });
          let resultat: Awaited<ReturnType<typeof executer>>;
          try {
            resultat = await executer(commande);
          } catch (erreur) {
            resultat = { statut: "echec", erreur: messageErreur(erreur) };
          }
          try {
            const envoi = await http(
              `/api/agent/commandes/${encodeURIComponent(commande.ref)}/resultat`,
              { agent: NOM, ...resultat },
            );
            journal("Résultat envoyé", {
              ref: commande.ref,
              statut: resultat.statut,
              http: envoi.statut,
            });
          } catch (erreur) {
            // La commande expirera côté LCD ; l'agent reprend la boucle.
            journal("Envoi du résultat impossible", {
              ref: commande.ref,
              erreur: messageErreur(erreur),
            });
          }
        }
      }
    } catch (erreur) {
      if (arret.signal.aborted) break;
      journal("LCD injoignable ; nouvelle tentative au prochain tour.", {
        erreur: messageErreur(erreur),
      });
    }

    await new Promise<void>((resolve) => {
      const minuteur = setTimeout(resolve, INTERVALLE);
      arret.signal.addEventListener(
        "abort",
        () => {
          clearTimeout(minuteur);
          resolve();
        },
        { once: true },
      );
    });
  }
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    journal("Arrêt demandé.");
    tourne = false;
    arret.abort();
  });
}

journal("Agent local démarré.", {
  lcd: LCD_URL,
  intervalleMs: INTERVALLE,
});
void boucle();
