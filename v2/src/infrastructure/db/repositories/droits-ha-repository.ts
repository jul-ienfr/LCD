/**
 * Dépôt Drizzle des droits Home Assistant — spec 008, T011.
 *
 * Toutes les lectures passent par `withTenant()` : la RLS filtre par
 * `app.tenant_id`. Un droit d'un autre tenant reste inatteignable même si son
 * `logement_id` est deviné.
 */

import { and, eq } from "drizzle-orm";

import type {
  CreerDroitData,
  DroitsHaRepository,
} from "@/application/ports/droits-ha-repository";
import {
  appliquerRetraits,
  droitsEffectifs,
  droitsParDefaut,
  PROFILS_HA,
  type DroitHa,
  type ProfilHa,
} from "@/domain/ha/droits";
import { withTenant } from "../client";
import { droitsHa } from "../schema";

function versDomaine(row: typeof droitsHa.$inferSelect): DroitHa {
  return {
    profil: row.profil as ProfilHa,
    niveau: row.niveau as "lecture" | "action",
    capacite: row.capacite,
    cible: row.cible,
  };
}

export class DrizzleDroitsHaRepository implements DroitsHaRepository {
  /**
   * Droits d'un profil : défauts du domaine, moins les retraits explicites,
   * plus les ajouts explicites.
   *
   * On lit TOUTES les lignes, y compris inactives : une ligne `actif = false`
   * est un retrait explicite, et elle doit gagner sur le défaut. Sans ça,
   * retirer un droit serait impossible — il réapparaîtrait au chargement
   * suivant, et l'écran afficherait un droit que la décision refuse.
   */
  async lister(
    tenantId: string,
    logementId: string,
    profil: ProfilHa,
  ): Promise<DroitHa[]> {
    return withTenant(tenantId, async (tx) => {
      const lignes = await tx
        .select()
        .from(droitsHa)
        .where(
          and(
            eq(droitsHa.tenantId, tenantId),
            eq(droitsHa.logementId, logementId),
            eq(droitsHa.profil, profil),
          ),
        );

      // L'administrateur n'a pas de ligne : son périmètre est le tenant
      // entier, décidé par la route. On lui rend le jeu du gestionnaire pour
      // que l'écran d'administration ait quelque chose à afficher, sans
      // écrire de droit en base.
      const profilEffectif: ProfilHa =
        profil === "admin" ? "gestionnaire" : profil;
      const actifs = lignes
        .filter((l) => l.actif && l.profil === profilEffectif)
        .map(versDomaine);
      const retires = lignes
        .filter((l) => !l.actif && l.profil === profilEffectif)
        .map((l) => ({ capacite: l.capacite, cible: l.cible }));

      return appliquerRetraits(
        droitsEffectifs(actifs, droitsParDefaut(logementId), profilEffectif),
        retires,
      ).map((d) => ({ ...d, profil }));
    });
  }

  /**
   * Tous les droits EFFECTIFS d'un logement, tous profils confondus.
   *
   * Les défauts sont fusionnés profil par profil, puis les retraits explicites
   * sont appliqués. Un écran d'administration qui afficherait seulement les
   * lignes de la table montrerait une case vide alors qu'un droit existe.
   */
  async listerParLogement(
    tenantId: string,
    logementId: string,
  ): Promise<DroitHa[]> {
    return withTenant(tenantId, async (tx) => {
      const lignes = await tx
        .select()
        .from(droitsHa)
        .where(
          and(
            eq(droitsHa.tenantId, tenantId),
            eq(droitsHa.logementId, logementId),
          ),
        );

      return PROFILS_HA.flatMap((profil) => {
        const actifs = lignes
          .filter((l) => l.actif && l.profil === profil)
          .map(versDomaine);
        const retires = lignes
          .filter((l) => !l.actif && l.profil === profil)
          .map((l) => ({ capacite: l.capacite, cible: l.cible }));
        return appliquerRetraits(
          droitsEffectifs(actifs, droitsParDefaut(logementId), profil),
          retires,
        );
      });
    });
  }

  async enregistrer(tenantId: string, data: CreerDroitData): Promise<DroitHa> {
    return withTenant(tenantId, async (tx) => {
      const [ligne] = await tx
        .insert(droitsHa)
        .values({
          tenantId,
          logementId: data.logementId,
          profil: data.profil,
          niveau: data.niveau ?? "action",
          capacite: data.capacite,
          cible: data.cible,
          limites: data.limites ?? {},
          source: data.source,
          actif: true,
        })
        // Rejouer met à jour au lieu d'échouer sur l'index unique.
        .onConflictDoUpdate({
          target: [
            droitsHa.logementId,
            droitsHa.profil,
            droitsHa.capacite,
            droitsHa.cible,
          ],
          set: {
            niveau: data.niveau ?? "action",
            limites: data.limites ?? {},
            source: data.source,
            actif: true,
            updatedAt: new Date(),
          },
        })
        .returning();
      return versDomaine(ligne!);
    });
  }

  async supprimer(
    tenantId: string,
    logementId: string,
    profil: ProfilHa,
    capacite: string,
    cible: string,
  ): Promise<boolean> {
    return withTenant(tenantId, async (tx) => {
      const supprimees = await tx
        .delete(droitsHa)
        .where(
          and(
            eq(droitsHa.tenantId, tenantId),
            eq(droitsHa.logementId, logementId),
            eq(droitsHa.profil, profil),
            eq(droitsHa.capacite, capacite),
            eq(droitsHa.cible, cible),
          ),
        )
        .returning({ id: droitsHa.id });
      return supprimees.length > 0;
    });
  }
}