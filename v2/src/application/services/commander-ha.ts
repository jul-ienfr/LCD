/**
 * Service de commande Home Assistant (spec 008, T014-T019).
 *
 * Séquence imposée par `contracts/commande-ha.contract.md` :
 *   1. identifier l'acteur
 *   2. résoudre le droit      → refus AVANT tout réseau
 *   3. résoudre la fenêtre    → refus AVANT tout réseau
 *   4. valider la valeur      → refus AVANT tout réseau
 *   5. vérifier le quota
 *   6. appliquer
 *   7. vérifier l'effet
 *   8. journaliser
 *
 * Le point qui compte : aucun appel réseau n'est possible avant que le droit
 * **et** la fenêtre soient établis. Un refus métier rend `200`, jamais `5xx`.
 */

import { deciderDroit, type DroitHa, type MotifRefusHa, type ProfilHa } from "@/domain/ha/droits";
import { motifValeurInvalide, type DefinitionCapacite } from "@/domain/ha/capacites";
import type { CloturePourFenetre, LogementPourFenetre, ReservationPourFenetre } from "@/domain/ha/fenetre";

export type OutcomeCommande = "performed" | "refused" | "failed" | "sans_effet";

export interface DemandeCommande {
  tenantId: string;
  logementId: string;
  /** Box Home Assistant du logement. */
  boxId: string;
  capacite: string;
  cible: string;
  valeur: unknown;
  /** Identité de l'acteur, jamais prise du corps de la requête. */
  acteur: string;
  profil: ProfilHa;
  /**
   * Confirmation explicite de l'acteur. Transmise à la box pour les capacités
   * qui l'exigent (`ouvrir_porte`). Sans elle, la box refuserait — et c'est
   * voulu : une ouvriture ne part jamais d'un formulaire muet.
   */
  confirme?: boolean;
  maintenant: string;
  /** Séjour, pour un voyageur. */
  sejour?: {
    reservation: ReservationPourFenetre;
    logement?: LogementPourFenetre;
    cloture?: CloturePourFenetre | null;
  } | null;
}

export interface ResultatCommande {
  outcome: OutcomeCommande;
  reason: MotifRefusHa | "hors_bornes" | "quota_depasse" | "box_injoignable" | "etat_inchange" | "ok";
  capacite: string;
  cible: string;
  valeurAppliquee?: unknown;
  /** État relu après la commande, quand la vérification a eu lieu. */
  etatApres?: unknown;
}

/** Port de journal opérationnel (idempotence + vérification). */
export interface CommandesHaJournal {
  trouverParRef(tenantId: string, ref: string): Promise<{ outcome: string } | null>;
  enregistrer(input: {
    tenantId: string;
    logementId: string;
    capacite: string;
    cible: string;
    valeur: unknown;
    ref: string;
    acteur: string;
    profil: ProfilHa;
    outcome: OutcomeCommande;
    reason: string;
    etatAvant?: unknown;
    etatApres?: unknown;
  }): Promise<void>;
  /** Nombre de commandes de cette capacité sur ce logement dans la fenêtre. */
  compterDepuis(input: {
    tenantId: string;
    logementId: string;
    capacite: string;
    depuis: Date;
  }): Promise<number>;
}

/** Ce que le service demande à la box. */
export interface PortHa {
  lire(boxId: string, entites: readonly string[]): Promise<Record<string, unknown>>;
  commander(input: {
    boxId: string;
    domaine: string;
    service: string;
    cible: string;
    valeur: unknown;
    attribut?: string;
    confirme?: boolean;
  }): Promise<void>;
}

export interface DependancesCommande {
  droits: {
    lister(tenantId: string, logementId: string, profil: ProfilHa): Promise<DroitHa[]>;
  };
  capacites: ReadonlyMap<string, DefinitionCapacite>;
  journal: CommandesHaJournal;
  box: PortHa;
  /** Attente avant relecture, injectable pour les tests. */
  attendre?: (ms: number) => Promise<void>;
}

const DELAI_VERIFICATION_MS = 3000;

export class CommanderHa {
  constructor(private readonly deps: DependancesCommande) {}

  async executer(
    demande: DemandeCommande,
    ref: string,
  ): Promise<ResultatCommande> {
    const definition = this.deps.capacites.get(demande.capacite);

    // Idempotence : un `ref` déjà vu rend la réponse stockée, sans second appel.
    const deja = await this.deps.journal.trouverParRef(demande.tenantId, ref);
    if (deja) {
      return {
        outcome: deja.outcome as OutcomeCommande,
        reason: "ok",
        capacite: demande.capacite,
        cible: demande.cible,
      };
    }

    // 2. Droit — avant tout réseau.
    const droits = await this.deps.droits.lister(
      demande.tenantId,
      demande.logementId,
      demande.profil,
    );
    const decision = deciderDroit({
      profil: demande.profil,
      capacite: demande.capacite,
      cible: demande.cible,
      maintenant: demande.maintenant,
      droits,
      definition,
      sejour: demande.sejour ?? null,
    });
    if (!decision.autorise && decision.motif !== "ok") {
      return this.refuser(demande, ref, decision.motif, decision.explication ?? "");
    }

    // 4. Valeur — avant tout réseau. Les bornes sont celles du DROIT quand il
    // en pose (le propriétaire est borné plus étroitement que la capacité),
    // sinon celles de la capacité.
    const definitionEffective = decision.bornes
      ? { ...definition!, bornes: decision.bornes }
      : definition!;
    const motifValeur = motifValeurInvalide(definitionEffective, demande.valeur);
    if (motifValeur) {
      return this.refuser(demande, ref, "hors_bornes", motifValeur);
    }

    // 5. Quota.
    const quota = definition!.quota;
    if (quota) {
      const depuis = new Date(
        new Date(demande.maintenant).getTime() - quota.fenetreS * 1000,
      );
      const compte = await this.deps.journal.compterDepuis({
        tenantId: demande.tenantId,
        logementId: demande.logementId,
        capacite: demande.capacite,
        depuis,
      });
      if (compte >= quota.max) {
        return this.refuser(demande, ref, "quota_depasse", `Quota ${quota.max} atteint.`);
      }
    }

    const etatAvant = await this.lireEtat(demande, definition!);

    // 6. Appliquer.
    try {
      await this.deps.box.commander({
        boxId: demande.boxId,
        domaine: definition!.domaine,
        service: definition!.service,
        cible: demande.cible,
        valeur: demande.valeur,
        attribut: definition!.attribut,
        confirme: demande.confirme === true,
      });
    } catch (erreur) {
      const message = erreur instanceof Error ? erreur.message : String(erreur);
      await this.enregistrer(demande, ref, "failed", "box_injoignable", etatAvant);
      return {
        outcome: "failed",
        reason: "box_injoignable",
        capacite: demande.capacite,
        cible: demande.cible,
      };
    }

    // 7. Vérification d'effet : sans elle, on afficherait ce qu'on a demandé,
    //    pas ce qui est. Une clim en mode manuel ignore `set_temperature`.
    const etatApres = await this.verifierEffet(demande, definition!, etatAvant);

    const outcome: OutcomeCommande = etatApres.effectif ? "performed" : "sans_effet";
    const reason = etatApres.effectif ? "ok" : "etat_inchange";
    await this.enregistrer(demande, ref, outcome, reason, etatAvant, etatApres.valeur);

    return {
      outcome,
      reason,
      capacite: demande.capacite,
      cible: demande.cible,
      valeurAppliquee: demande.valeur,
      etatApres: etatApres.valeur,
    };
  }

  /** Lit l'état courant de la cible, sans jamais faire échouer la commande. */
  private async lireEtat(
    demande: DemandeCommande,
    definition: DefinitionCapacite,
  ): Promise<unknown> {
    const lecture = definition.verification?.lecture ?? "state";
    try {
      const etats = await this.deps.box.lire(demande.boxId, [demande.cible]);
      return etats[`${demande.cible}.${lecture}`] ?? etats[demande.cible] ?? null;
    } catch {
      // Une lecture impossible ne bloque pas : elle prive seulement de la
      // comparaison `avant` / `après`.
      return null;
    }
  }

  private async verifierEffet(
    demande: DemandeCommande,
    definition: DefinitionCapacite,
    etatAvant: unknown,
  ): Promise<{ effectif: boolean; valeur: unknown }> {
    const verification = definition.verification;
    // Sans règle de vérification, la commande est acceptée telle quelle : on ne
    // peut pas affirmer `sans_effet` sans savoir quoi comparer.
    if (!verification) return { effectif: true, valeur: null };

    const attendre = this.deps.attendre ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
    await attendre((verification.delaiS ?? 3) * 1000);

    const apres = await this.lireEtat(demande, definition);

    // Une capacité booléenne (lumière, porte) n'a pas de valeur cible : on
    // constate seulement que quelque chose a changé.
    if (definition.type === "booleen") {
      return { effectif: apres !== etatAvant, valeur: apres };
    }

    if (typeof apres === "number" && typeof demande.valeur === "number") {
      const tolerance = verification.tolerance ?? 0.5;
      return { effectif: Math.abs(apres - demande.valeur) <= tolerance, valeur: apres };
    }

    // Comparaison générique : on ne peut conclure que si quelque chose a bougé.
    return { effectif: apres !== etatAvant, valeur: apres };
  }

  private async refuser(
    demande: DemandeCommande,
    ref: string,
    motif: MotifRefusHa | "hors_bornes" | "quota_depasse",
    explication: string,
  ): Promise<ResultatCommande> {
    await this.enregistrer(demande, ref, "refused", motif);
    return {
      outcome: "refused",
      reason: motif,
      capacite: demande.capacite,
      cible: demande.cible,
    };
  }

  private async enregistrer(
    demande: DemandeCommande,
    ref: string,
    outcome: OutcomeCommande,
    reason: string,
    etatAvant?: unknown,
    etatApres?: unknown,
  ): Promise<void> {
    await this.deps.journal.enregistrer({
      tenantId: demande.tenantId,
      logementId: demande.logementId,
      capacite: demande.capacite,
      cible: demande.cible,
      valeur: demande.valeur,
      ref,
      acteur: demande.acteur,
      profil: demande.profil,
      outcome,
      reason,
      etatAvant,
      etatApres,
    });
  }
}
