/**
 * Service d'ouverture d'une porte — spec 007, le seul chemin.
 *
 * Séquence fixée par `contracts/ouverture.contract.md` :
 *   1. valider (confirmation explicite)
 *   2. résoudre le couple (logement, porte) — en base, sous RLS
 *   3. dériver l'objet logique `logX_ouvrir_<porte>`
 *   4. résoudre la box (table d'abord, repli environnement)
 *   5. appeler la box
 *   6. écrire exactement une ligne d'audit, quel que soit le chemin
 *
 * Aucun réessai sur échec réseau : une écriture sans clé d'idempotence peut
 * avoir abouti, et un second appel ouvrirait deux fois (FR-011).
 */

import type { RuntimeBox } from "@/application/ports/runtime-box";
import { ErreurMetier } from "@/domain/erreurs";
import type { PortesRepository } from "@/application/ports/portes-repository";
import type {
  DemandeOuverture,
  MotifRefus,
  ResultatOuverture,
} from "@/domain/portes/porte";
import { objetLogique } from "@/domain/portes/porte";
import {
  deciderAvantAppel,
  motifDepuisReponseHa,
} from "@/domain/portes/politique-ouverture";

/** Écrivain d'audit injecté : l'infrastructure décide où et comment. */
export interface JournalOuverture {
  ecrire(entree: {
    tenantId: string;
    acteur: string;
    porteCode: string | null;
    logementCode: string | null;
    outcome: ResultatOuverture["outcome"];
    reason: MotifRefus | "";
    source: DemandeOuverture["source"];
    boxId: string | null;
    dureeMs: number;
  }): Promise<void>;
}

export interface DependancesOuverture {
  portes: PortesRepository;
  box: RuntimeBox;
  journal: JournalOuverture;
  /** Horloge injectable pour les tests. */
  maintenant?: () => number;
}

export function creerOuvrirPorte(deps: DependancesOuverture) {
  const maintenant = deps.maintenant ?? (() => Date.now());

  return async function ouvrirPorte(
    demande: DemandeOuverture,
  ): Promise<ResultatOuverture> {
    const debut = maintenant();
    let porteCode: string | null = null;
    let logementCode: string | null = null;
    let boxId: string | null = null;

    async function terminer(
      outcome: ResultatOuverture["outcome"],
      reason: MotifRefus | "",
    ): Promise<ResultatOuverture> {
      const dureeMs = maintenant() - debut;
      const resultat: ResultatOuverture = {
        outcome,
        reason,
        porteCode,
        logementCode,
        boxId,
        dureeMs,
      };
      // Une ligne, toujours — y compris sur refus et sur échec (FR-012).
      await deps.journal.ecrire({
        tenantId: demande.tenantId,
        acteur: demande.acteur,
        porteCode,
        logementCode,
        outcome,
        reason,
        source: demande.source,
        boxId,
        dureeMs,
      });
      return resultat;
    }

    // 1–2. Décision avant tout réseau.
    const resolution = await deps.portes.resoudre(
      demande.tenantId,
      demande.logementId,
      demande.porteId,
    );
    const decision = deciderAvantAppel(resolution, demande.confirme);
    if (decision.issue !== "performed") {
      if (resolution) {
        porteCode = resolution.porte.code;
        boxId = resolution.site.boxId;
      }
      logementCode = await deps.portes.codeLogement(
        demande.tenantId,
        demande.logementId,
      );
      return terminer(decision.issue, decision.motif);
    }

    // Décision « performed » implique une résolution non nulle.
    const resolue = resolution!;
    porteCode = resolue.porte.code;
    boxId = resolue.site.boxId;
    logementCode =
      (await deps.portes.codeLogement(demande.tenantId, demande.logementId)) ??
      null;

    // 3–4. La box est déjà résolue par le dépôt (table `lcd_sites`).
    //      `scriptCible` est un nom logique, jamais un entity_id.
    try {
      // 5. Appel. Pas de réessai : voir l'en-tête.
      //
      // Payload au format attendu par `lcd.ouvrir_porte` (intégration
      // `homeassistant-marketplace`) : c'est ce service qui exécute le script
      // de garde ET pousse l'événement signé vers `/api/ha/evenements`. Il
      // porte les deux noms, `logement_id`/`confirme` (service) et
      // `logement`/`confirmed` (script), pour rester compatible avec un
      // `scriptCible` pointant directement le script de garde.
      await deps.box.executer(resolue.site.boxId, resolue.porte.scriptCible, {
        porte: resolue.porte.code,
        logement_id: logementCode,
        logement: logementCode,
        script_cible: resolue.porte.scriptCible,
        confirme: true,
        confirmed: true,
        objet: logementCode
          ? objetLogique(logementCode, resolue.porte.code)
          : null,
        deviceApiId: resolue.deviceApiId,
        source: demande.source,
        actor: demande.acteur,
      });
    } catch (erreur) {
      // Un refus métier de la box (`ErreurMetier`) et une panne réseau ne sont
      // pas la même chose : le premier est une décision, le second une
      // incertitude. Aucun des deux n'est rejoué (FR-011).
      if (erreur instanceof ErreurMetier) {
        const motif = motifDepuisReponseHa(erreur.message);
        return terminer("refused", motif === "" ? "garde_refusee" : motif);
      }
      // Panne réseau ou timeout : l'écriture a peut-être abouti, on ne rejoue
      // jamais et on le dit comme un échec, pas comme un refus.
      return terminer("failed", "box_injoignable");
    }

    return terminer("performed", "");
  };
}
