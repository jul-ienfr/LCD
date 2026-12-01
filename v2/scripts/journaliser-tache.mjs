#!/usr/bin/env node
/**
 * Journalise une tâche planifiée externe (spec 006, FR-001).
 *
 * `sauvegarde` et `restauration-controle` ne sont pas des routes cron : elles
 * tournent dans `backup-vps.sh` et `verifier-restauration.sh`. Ce script poste
 * leur résultat sur `/api/cron/journaliser-tache`, ce qui les fait apparaître
 * dans le journal d'exécution et dans le contrôle d'absence (FR-002) — un
 * backup qui cesse de tourner finit donc par alerter.
 *
 * Usage :
 *   node scripts/journaliser-tache.mjs \
 *     --tache sauvegarde --statut ok --debut "$DEBUT" --fin "$(date -u +%FT%TZ)" \
 *     --compteurs '{"fichiers":3}' --erreur ""
 *
 * Un échec de journalisation ne doit jamais masquer le résultat de la tâche :
 * le script sort en 0 quand APP_URL ou CRON_SECRET manquent, et en 1 quand le
 * serveur refuse — le script appelant décide (il alerte déjà de son côté).
 */

const args = process.argv.slice(2);
const option = (nom, defaut = "") => {
  const index = args.indexOf(`--${nom}`);
  return index === -1 ? defaut : (args[index + 1] ?? defaut);
};

const tache = option("tache");
const statut = option("statut", "ok");
const debut = option("debut");
const fin = option("fin", new Date().toISOString());
const erreur = option("erreur");
const url = (process.env.APP_URL ?? process.env.LCD_APP_URL ?? "").replace(/\/$/, "");
const secret = process.env.CRON_SECRET ?? "";

let compteurs = {};
const brut = option("compteurs");
if (brut) {
  try {
    const charge = JSON.parse(brut);
    if (charge && typeof charge === "object" && !Array.isArray(charge)) {
      compteurs = charge;
    }
  } catch {
    console.error("Compteurs illisibles (JSON attendu) : ignorés.");
  }
}

if (!tache) {
  console.error("--tache est requis (sauvegarde | restauration-controle).");
  process.exit(2);
}
if (!url || !secret) {
  // Avant go-live, APP_URL/CRON_SECRET peuvent manquer : la tâche a bien
  // tourné, on le dit sans faire échouer le script appelant.
  console.error("APP_URL et CRON_SECRET absents : journalisation ignorée.");
  process.exit(0);
}

const corps = {
  tache,
  statut,
  debut: debut || undefined,
  fin,
  compteurs,
  erreur: erreur || null,
};

try {
  const reponse = await fetch(`${url}/api/cron/journaliser-tache`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${secret}`,
    },
    body: JSON.stringify(corps),
  });
  const texte = await reponse.text();
  if (!reponse.ok) {
    console.error(`Journalisation refusée : HTTP ${reponse.status} ${texte}`);
    process.exit(1);
  }
  console.log(`Tâche journalisée : ${texte}`);
} catch (cause) {
  console.error(`Journalisation injoignable : ${cause.message}`);
  process.exit(1);
}
