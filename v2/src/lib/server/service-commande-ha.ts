/**
 * Point d'entrée unique de la commande HA depuis LCD (spec 008).
 *
 * La route API et les écrans appellent cette fonction : sans elle, la
 * résolution du box, du séjour et du profil serait dupliquée et pourrait
 * diverger.
 *
 * Le profil est DÉDUIT de la session, jamais du corps de la requête. Un corps
 * qui porterait un `profil` ou un `acteur` est ignoré.
 */

import { CommanderHa, type ResultatCommande } from "@/application/services/commander-ha";
import type { DefinitionCapacite } from "@/domain/ha/capacites";
import type { ProfilHa } from "@/domain/ha/droits";
import { capacitesServeurDepuisEnv } from "@/infrastructure/config/capacites-yaml";
import { creerPortHa } from "@/infrastructure/adapters/ha-box";
import { DrizzleCommandesHaJournal } from "@/infrastructure/db/repositories/commandes-ha-repository";
import { DrizzleDroitsHaRepository } from "@/infrastructure/db/repositories/droits-ha-repository";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { DrizzleReservationRepository } from "@/infrastructure/db/repositories/reservation-repository";
import { env } from "@/lib/env";
import { logErreur } from "@/lib/logger";
import { resoudreBoxDuLogement } from "@/lib/server/sites-config";
import { creerPortHaSelonSites } from "@/lib/server/port-ha-sites";
import { clotureDeSejour } from "@/lib/server/cloture-sejour";

export interface DemandeCommandeLcd {
  tenantId: string;
  logementId: string;
  capacite: string;
  cible: string;
  valeur: unknown;
  acteur: string;
  profil: ProfilHa;
  /** Confirmation explicite, exigée par la box pour `ouvrir_porte`. */
  confirme?: boolean;
  /** Séjour, pour un voyageur : identifié par son jeton. */
  sejour?: { reservationId: string; logementId: string } | null;
}

/**
 * Capacités disponibles côté serveur.
 *
 * Un `capacites.yaml` configuré (`CAPACITES_YAML`) remplace les défauts du
 * domaine : c'est la donnée de la box, pas une liste en dur. Sans fichier, les
 * défauts s'appliquent — un déploiement existant ne change pas de comportement.
 */
export function capacitesServeur(): ReadonlyMap<string, DefinitionCapacite> {
  return capacitesServeurDepuisEnv(env.CAPACITES_YAML);
}

export async function commanderDepuisLcd(
  demande: DemandeCommandeLcd,
  ref: string,
): Promise<ResultatCommande> {
  const box = await resoudreBoxDuLogement(demande.tenantId, demande.logementId);
  if (!box) {
    return {
      outcome: "failed",
      reason: "box_injoignable",
      capacite: demande.capacite,
      cible: demande.cible,
    };
  }

  // Séjour : uniquement pour un voyageur, et lu depuis la réservation —
  // jamais depuis le corps de la requête. Les heures viennent du logement.
  let sejour = null;
  if (demande.profil === "voyageur" && demande.sejour) {
    const reservation = await new DrizzleReservationRepository().trouverParId(
      demande.tenantId,
      demande.sejour.reservationId,
    );
    if (reservation && reservation.logementId === demande.sejour.logementId) {
      const [logement, cloture] = await Promise.all([
        new DrizzleLogementRepository().trouverParId(
          demande.tenantId,
          reservation.logementId,
        ),
        clotureDeSejour(demande.tenantId, reservation.id),
      ]);
      sejour = {
        reservation: {
          debut: reservation.debut,
          fin: reservation.fin,
          statut: reservation.statut,
        },
        logement: logement
          ? {
              checkinHeure: logement.checkinHeure,
              checkoutHeure: logement.checkoutHeure,
            }
          : undefined,
        cloture,
      };
    }
  }

  try {
    return await new CommanderHa({
      droits: new DrizzleDroitsHaRepository(),
      capacites: capacitesServeur(),
      journal: new DrizzleCommandesHaJournal(),
      // Site appairé : la commande part par l'agent local (LCD est hébergé
      // dehors). Sinon, chemin direct historique.
      box: creerPortHaSelonSites({
        tenantId: demande.tenantId,
        logementId: demande.logementId,
        acteur: demande.acteur,
        direct: creerPortHa(env.BOX_RUNTIME_CONFIG),
        // L'agent long-poll : une réponse arrive en général en < 1 s. Dix
        // secondes laissent une marge raisonnable sans faire attendre une
        // porte pendant l'attente Wi-Fi de 20 s.
        timeoutMs: 10_000,
      }),
      attendre: (ms) => new Promise((resoudre) => setTimeout(resoudre, ms)),
    }).executer(
      {
        tenantId: demande.tenantId,
        logementId: demande.logementId,
        boxId: box.boxId,
        capacite: demande.capacite,
        cible: demande.cible,
        valeur: demande.valeur,
        acteur: demande.acteur,
        profil: demande.profil,
        confirme: demande.confirme === true,
        maintenant: new Date().toISOString(),
        sejour,
      },
      ref,
    );
  } catch (erreur) {
    logErreur("ha.commander", erreur, {
      tenantId: demande.tenantId,
      logementId: demande.logementId,
      capacite: demande.capacite,
    });
    return {
      outcome: "failed",
      reason: "box_injoignable",
      capacite: demande.capacite,
      cible: demande.cible,
    };
  }
}
