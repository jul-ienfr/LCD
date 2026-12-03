/**
 * Port du dépôt de droits Home Assistant (spec 008, T011).
 *
 * Le port ne connaît que des types du domaine. Toute lecture passe par
 * `withTenant()` côté implémentation : la RLS filtre par `app.tenant_id`, si
 * bien qu'un `logement_id` d'un autre tenant reste inatteignable.
 */

import type { DroitHa, ProfilHa } from "@/domain/ha/droits";

export interface CreerDroitData {
  logementId: string;
  profil: ProfilHa;
  niveau?: "lecture" | "action";
  capacite: string;
  cible: string;
  limites?: Record<string, unknown>;
  source: "role" | "sejour";
}

export interface DroitsHaRepository {
  /** Droits accordés à ce profil sur ce logement. */
  lister(tenantId: string, logementId: string, profil: ProfilHa): Promise<DroitHa[]>;

  /** Tous les droits d'un logement, tous profils confondus (écran admin). */
  listerParLogement(tenantId: string, logementId: string): Promise<DroitHa[]>;

  /**
   * Crée ou remplace un droit. Idempotent sur
   * `(logement, profil, capacité, cible)` : rejouer met à jour le niveau et
   * les limites plutôt que d'échouer sur l'index unique.
   */
  enregistrer(tenantId: string, data: CreerDroitData): Promise<DroitHa>;

  /** Retire un droit. Retourne `false` s'il n'existait pas. */
  supprimer(
    tenantId: string,
    logementId: string,
    profil: ProfilHa,
    capacite: string,
    cible: string,
  ): Promise<boolean>;
}
