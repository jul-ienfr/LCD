/**
 * Règles d'escalade messagerie modifiables sans redéploiement (spec 006,
 * FR-014 et FR-050).
 *
 * Les valeurs par défaut sont dans le domaine (`REGLES_ESCALADE_DEFAUT`) ;
 * une valeur enregistrée en base (`parametres_site`) la remplace, avec un
 * cache mémoire de 60 s — le même mécanisme que les seuils d'alerte.
 *
 * Le délai `0` désactive la règle de première réponse (comportement du
 * domaine) ; les mots-clés sont une liste séparée par des virgules.
 */

import {
  REGLES_ESCALADE_DEFAUT,
  type ReglesEscaladeMessagerie,
} from "@/domain/escalade-messagerie";
import { DrizzleParametresSiteRepository } from "@/infrastructure/db/repositories/parametres-site-repository";
import { logErreur } from "@/lib/logger";

const TTL_MS = 60_000;

const CLES = {
  delai: "escalade.delai_premiere_reponse_minutes",
  motsCles: "escalade.mots_cles_urgence",
} as const;

let cache: { valeurs: ReglesEscaladeMessagerie; expire: number } | null = null;

function delai(valeur: string | null, fallback: number): number {
  if (valeur === null || valeur.trim() === "") return fallback;
  const n = Number(valeur);
  if (!Number.isFinite(n)) return fallback;
  // 0 = règle désactivée ; au-delà d'un an la valeur est aberrante.
  return Math.max(0, Math.min(525_600, Math.round(n)));
}

function motsCles(valeur: string | null, fallback: readonly string[]): string[] {
  if (valeur === null || valeur.trim() === "") return [...fallback];
  const liste = valeur
    .split(",")
    .map((mot) => mot.trim())
    .filter((mot) => mot.length > 0);
  return liste.length > 0 ? liste : [...fallback];
}

/** Règles effectives (base surchargée, repli sur les défauts). */
export async function lireReglesEscalade(): Promise<ReglesEscaladeMessagerie> {
  const maintenant = Date.now();
  if (cache && cache.expire > maintenant) return cache.valeurs;

  try {
    const repo = new DrizzleParametresSiteRepository();
    const [delaiBrut, motsBruts] = await Promise.all([
      repo.lire(CLES.delai),
      repo.lire(CLES.motsCles),
    ]);
    const valeurs: ReglesEscaladeMessagerie = {
      delaiPremiereReponseMinutes: delai(
        delaiBrut,
        REGLES_ESCALADE_DEFAUT.delaiPremiereReponseMinutes,
      ),
      motsClesUrgence: motsCles(
        motsBruts,
        REGLES_ESCALADE_DEFAUT.motsClesUrgence,
      ),
    };
    cache = { valeurs, expire: maintenant + TTL_MS };
    return valeurs;
  } catch (erreur) {
    logErreur("regles-escalade.lecture", erreur);
    return REGLES_ESCALADE_DEFAUT;
  }
}

export function invaliderCacheReglesEscalade(): void {
  cache = null;
}

export interface PatchReglesEscalade {
  delaiPremiereReponseMinutes?: number;
  motsClesUrgence?: string[] | string;
}

/** Enregistre un patch de règles ; renvoie les règles effectives. */
export async function ecrireReglesEscalade(
  patch: PatchReglesEscalade,
): Promise<ReglesEscaladeMessagerie> {
  const repo = new DrizzleParametresSiteRepository();
  const courant = await lireReglesEscalade();
  const suivant: ReglesEscaladeMessagerie = { ...courant };
  const ecritures: Promise<void>[] = [];

  if (patch.delaiPremiereReponseMinutes !== undefined) {
    const v = delai(
      String(patch.delaiPremiereReponseMinutes),
      courant.delaiPremiereReponseMinutes,
    );
    suivant.delaiPremiereReponseMinutes = v;
    ecritures.push(repo.ecrire(CLES.delai, String(v)));
  }

  if (patch.motsClesUrgence !== undefined) {
    const brut = Array.isArray(patch.motsClesUrgence)
      ? patch.motsClesUrgence.join(",")
      : patch.motsClesUrgence;
    const liste = motsCles(brut, courant.motsClesUrgence);
    suivant.motsClesUrgence = liste;
    ecritures.push(repo.ecrire(CLES.motsCles, liste.join(",")));
  }

  await Promise.all(ecritures);
  cache = { valeurs: suivant, expire: Date.now() + TTL_MS };
  return suivant;
}
