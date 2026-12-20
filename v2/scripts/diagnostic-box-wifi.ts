/**
 * Diagnostic Wi-Fi d'une box — LECTURE SEULE.
 *
 * Ce script ne crée, ne révoque et ne change RIEN : il se connecte (login
 * admin), lit les réglages, affiche le réseau principal et l'état du réseau
 * invité (sans jamais afficher une clé), puis s'arrête.
 *
 * Il sert de première étape avant toute écriture sur une box réelle :
 *
 *   WIFI_BOX_CONFIG='{"log1":{…}}' npx tsx scripts/diagnostic-box-wifi.ts -l log1
 *
 * Sortie : 0 = box joignable, 1 = box indisponible/identifiants refusés,
 * 2 = configuration absente ou invalide. Aucune écriture, aucun redémarrage.
 */
import {
  aWifiInviteLecture,
  aWifiPrincipal,
} from "@/application/ports/wifi-invite";
import { creerFabriqueWifiInvite } from "@/infrastructure/adapters/wifi-invite";

interface EntreeConfig {
  operateur?: unknown;
  baseUrl?: unknown;
  variante?: unknown;
}

function argument(nom: string): string | undefined {
  const index = process.argv.indexOf(nom);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

function sortir(code: number, message?: string): never {
  if (message) console.error(message);
  process.exit(code);
}

const logement = argument("--logement") ?? argument("-l");
if (!logement) {
  sortir(2, "Usage : diagnostic-box-wifi.ts --logement <code>");
}

const brut = process.env.WIFI_BOX_CONFIG ?? "";
if (!brut.trim()) {
  sortir(
    2,
    "WIFI_BOX_CONFIG absent. Renseignez-le dans .env.agent (jamais dans le chat).",
  );
}

let config: Record<string, EntreeConfig>;
try {
  const valeur = JSON.parse(brut) as unknown;
  if (typeof valeur !== "object" || valeur === null || Array.isArray(valeur)) {
    throw new Error("objet attendu");
  }
  config = valeur as Record<string, EntreeConfig>;
} catch {
  sortir(2, "WIFI_BOX_CONFIG n’est pas un JSON valide.");
}

const entree = config[logement];
if (!entree?.baseUrl) {
  sortir(2, `Aucune configuration Wi-Fi pour le logement « ${logement} ».`);
}

const port = creerFabriqueWifiInvite(brut).pourLogement(logement);
if (!port) {
  sortir(2, `Aucune box exploitable pour le logement « ${logement} ».`);
}

async function principal(): Promise<void> {
  const operateur = String(entree.operateur ?? "inconnu");
  const variante = String(entree.variante ?? "auto");
  console.log("=== Diagnostic Wi-Fi — LECTURE SEULE ===");
  console.log(`Logement     : ${logement}`);
  console.log(`Opérateur    : ${operateur} (variante ${variante})`);
  console.log(`Box          : ${String(entree.baseUrl)}`);

  const disponible = await port.estDisponible();
  console.log(`Disponible   : ${disponible ? "oui" : "non"}`);
  if (!disponible) {
    console.log(
      "Aucune écriture effectuée. Vérifiez l’adresse et le mot de passe admin, puis relancez.",
    );
    process.exitCode = 1;
    return;
  }

  if (aWifiPrincipal(port)) {
    const reseau = await port.lireReseauPrincipal();
    console.log(
      reseau
        ? `Réseau princ.: « ${reseau.ssid} » (clé lisible : ${reseau.cle ? "oui" : "non"})`
        : "Réseau princ.: illisible",
    );
  } else {
    console.log("Réseau princ.: non exposé par cet adapter");
  }

  if (aWifiInviteLecture(port)) {
    const invite = await port.lireReseauInvite();
    console.log(
      invite
        ? `Réseau invité: actif=${invite.actif ? "oui" : "non"}, ssid=« ${invite.ssid ?? "—"} », clé définie=${invite.cleDefinie ? "oui" : "non"}`
        : "Réseau invité: illisible",
    );
  } else {
    console.log("Réseau invité: non exposé par cet adapter");
  }

  console.log("Aucune écriture effectuée.");
}

principal().catch((erreur: unknown) => {
  console.error(
    `Diagnostic interrompu : ${erreur instanceof Error ? erreur.message : String(erreur)}`,
  );
  process.exitCode = 1;
});
