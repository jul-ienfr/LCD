/**
 * Cache d'états Home Assistant (spec 008, T027 / FR-002).
 *
 * La règle, et sa limite :
 *
 *   - un ÉTAT d'appareil peut être réutilisé 30 s : c'est une donnée de
 *     confort, et HA la repousse de toute façon par webhook ;
 *   - la FENÊTRE d'un séjour n'entre JAMAIS ici : elle est recalculée à chaque
 *     requête depuis la réservation. Mettre la fenêtre en cache ferait qu'une
 *     prolongation ou une clôture attendrait 30 s pour prendre effet.
 *
 * Ce module est pur (horloge injectée) : les tests n'attendent pas 30 s.
 */

export const TTL_ETATS_S = 30;

interface Entree {
  etats: Readonly<Record<string, unknown>>;
  luA: number;
}

export class CacheEtatsHa {
  private readonly entrees = new Map<string, Entree>();

  constructor(private readonly ttlS: number = TTL_ETATS_S) {}

  private cle(tenantId: string, logementId: string): string {
    return `${tenantId}:${logementId}`;
  }

  /** États encore frais, ou `null` si absents ou périmés. */
  lire(
    tenantId: string,
    logementId: string,
    maintenantMs: number = Date.now(),
  ): Record<string, unknown> | null {
    const cle = this.cle(tenantId, logementId);
    const entree = this.entrees.get(cle);
    if (!entree) return null;
    if (maintenantMs - entree.luA >= this.ttlS * 1000) {
      this.entrees.delete(cle);
      return null;
    }
    return { ...entree.etats };
  }

  ecrire(
    tenantId: string,
    logementId: string,
    etats: Record<string, unknown>,
    maintenantMs: number = Date.now(),
  ): void {
    this.entrees.set(this.cle(tenantId, logementId), {
      etats: { ...etats },
      luA: maintenantMs,
    });
  }

  /** Vide une entrée, ou tout le cache quand aucun logement n'est nommé. */
  vider(tenantId?: string, logementId?: string): void {
    if (tenantId === undefined) {
      this.entrees.clear();
      return;
    }
    if (logementId === undefined) {
      for (const cle of [...this.entrees.keys()]) {
        if (cle.startsWith(`${tenantId}:`)) this.entrees.delete(cle);
      }
      return;
    }
    this.entrees.delete(this.cle(tenantId, logementId));
  }
}

/** Cache partagé des écrans. Un seul par processus, jamais par requête. */
export const cacheEtatsHa = new CacheEtatsHa();
