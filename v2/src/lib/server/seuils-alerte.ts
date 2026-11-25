/**
 * Seuils d'alerte configurables sans redéploiement (spec 006, FR-014).
 *
 * Les valeurs par défaut viennent des variables d'environnement ; une valeur
 * enregistrée en base (`parametres_site`) la remplace. Le cache mémoire évite
 * un SELECT à chaque contrôle (TTL 60 s) — un changement est visible en moins
 * d'une minute sans redémarrage.
 */

import { env } from "@/lib/env";
import { logErreur } from "@/lib/logger";
import { DrizzleParametresSiteRepository } from "@/infrastructure/db/repositories/parametres-site-repository";

const TTL_MS = 60_000;

export interface SeuilsAlerte {
  disqueGo: number;
  tlsJours: number;
  heartbeatBoxMinutes: number;
  notificationDelaiMinutes: number;
}

const CLES = {
  disqueGo: "alerte.seuil.disque_go",
  tlsJours: "alerte.seuil.tls_jours",
  heartbeatBoxMinutes: "alerte.seuil.heartbeat_box_minutes",
  notificationDelaiMinutes: "alerte.seuil.notification_delai_minutes",
} as const;

function defauts(): SeuilsAlerte {
  return {
    disqueGo: env.ALERTE_DISQUE_GO,
    tlsJours: env.ALERTE_TLS_JOURS,
    heartbeatBoxMinutes: env.BOX_HEARTBEAT_MAX_MINUTES,
    notificationDelaiMinutes: env.ALERTE_NOTIFICATION_DELAI_MINUTES,
  };
}

let cache: { valeurs: SeuilsAlerte; expire: number } | null = null;

function nombre(valeur: string | null, fallback: number, min: number, max: number): number {
  if (valeur === null) return fallback;
  const n = Number(valeur);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export async function lireSeuilsAlerte(): Promise<SeuilsAlerte> {
  const maintenant = Date.now();
  if (cache && cache.expire > maintenant) return cache.valeurs;
  const d = defauts();
  try {
    const repo = new DrizzleParametresSiteRepository();
    const [disque, tls, heartbeat, delai] = await Promise.all([
      repo.lire(CLES.disqueGo),
      repo.lire(CLES.tlsJours),
      repo.lire(CLES.heartbeatBoxMinutes),
      repo.lire(CLES.notificationDelaiMinutes),
    ]);
    const valeurs: SeuilsAlerte = {
      disqueGo: nombre(disque, d.disqueGo, 0, 10_000),
      tlsJours: nombre(tls, d.tlsJours, 1, 365),
      heartbeatBoxMinutes: nombre(heartbeat, d.heartbeatBoxMinutes, 1, 10_080),
      notificationDelaiMinutes: nombre(delai, d.notificationDelaiMinutes, 1, 10_080),
    };
    cache = { valeurs, expire: maintenant + TTL_MS };
    return valeurs;
  } catch (error) {
    logErreur("seuils-alerte.lecture", error);
    return d;
  }
}

export function invaliderCacheSeuils(): void {
  cache = null;
}

export async function ecrireSeuilsAlerte(
  patch: Partial<SeuilsAlerte>,
): Promise<SeuilsAlerte> {
  const repo = new DrizzleParametresSiteRepository();
  const courant = await lireSeuilsAlerte();
  const suivant: SeuilsAlerte = { ...courant };

  const ecritures: Promise<void>[] = [];
  if (patch.disqueGo !== undefined) {
    const v = Math.max(0, Math.min(10_000, Number(patch.disqueGo)));
    if (Number.isFinite(v)) { suivant.disqueGo = v; ecritures.push(repo.ecrire(CLES.disqueGo, String(v))); }
  }
  if (patch.tlsJours !== undefined) {
    const v = Math.max(1, Math.min(365, Math.round(Number(patch.tlsJours))));
    if (Number.isFinite(v)) { suivant.tlsJours = v; ecritures.push(repo.ecrire(CLES.tlsJours, String(v))); }
  }
  if (patch.heartbeatBoxMinutes !== undefined) {
    const v = Math.max(1, Math.min(10_080, Math.round(Number(patch.heartbeatBoxMinutes))));
    if (Number.isFinite(v)) { suivant.heartbeatBoxMinutes = v; ecritures.push(repo.ecrire(CLES.heartbeatBoxMinutes, String(v))); }
  }
  if (patch.notificationDelaiMinutes !== undefined) {
    const v = Math.max(1, Math.min(10_080, Math.round(Number(patch.notificationDelaiMinutes))));
    if (Number.isFinite(v)) { suivant.notificationDelaiMinutes = v; ecritures.push(repo.ecrire(CLES.notificationDelaiMinutes, String(v))); }
  }

  await Promise.all(ecritures);
  cache = { valeurs: suivant, expire: Date.now() + TTL_MS };
  return suivant;
}
