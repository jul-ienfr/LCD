/**
 * Synchronisation fournisseur (spec 011, T031).
 *
 * Assemblage fin : l'orchestration est découpée dans
 * `synchroniser-fournisseur-orchestration.ts` (contexte, lecture/import,
 * calcul ARI, deltas, pousse par événement), chaque handler ≤ 25 de
 * complexité. Cette classe garde son API publique historique et le
 * garde-fou disjoncteur (FR-023).
 */

import { SEUIL_DISJONCTEUR_DEFAUT, effetDisjoncteur } from "@/domain/disjoncteur";
import type { CodeFournisseur } from "@/domain/fournisseur";
import type { BlocageRepository } from "../ports/blocage-repository";
import type { CanalRepository } from "../ports/canal-repository";
import type { FournisseurCanal } from "../ports/fournisseur-canal";
import type { FournisseurRepository } from "../ports/fournisseur-repository";
import type { LogementRepository } from "../ports/logement-repository";
import type { PlanTarifaireRepository } from "../ports/plan-tarifaire-repository";
import type { ReservationRepository } from "../ports/reservation-repository";
import type { RestrictionSejourRepository } from "../ports/restriction-sejour-repository";
import type { TarifRepository } from "../ports/tarif-repository";
import type { TarificationRepository } from "../ports/tarification-repository";
import type { TenantRepository } from "../ports/tenant-repository";
import {
  ImporterReservationsFournisseur,
  type ResultatImportReservationsFournisseur,
} from "./importer-reservations-fournisseur";
import {
  calculerDeltas,
  calculerEtatAri,
  fenetreSync,
  lireReservationsFournisseur,
  messageErreur,
  pousserDisponibilites,
  pousserPlans,
  pousserRestrictions,
  pousserTarifs,
  preparerContexte,
  type AppelSync,
  type DepsSynchroniserFournisseur,
} from "./synchroniser-fournisseur-orchestration";

export interface SynchroniserFournisseurInput {
  tenantId: string;
  logementId: string;
  /** Date de départ AAAA-MM-JJ ; injectée pour rendre le cas d'usage testable. */
  maintenant: string;
  horizonJours?: number;
  joursPasse?: number;
  cutoffJours?: number;
  bufferJours?: number;
  force?: boolean;
  /** Seuil du disjoncteur (FR-023) ; défaut 5 échecs consécutifs. */
  seuilDisjoncteur?: number;
}

export type StatutSyncFournisseur =
  | "ok"
  | "partiel"
  | "inchange"
  | "configuration_incomplete"
  | "lecture_seule";

export interface ResultatSyncFournisseur {
  statut: StatutSyncFournisseur;
  message: string | null;
  disponibilites: number;
  tarifs: number;
  restrictions: number;
  import: ResultatImportReservationsFournisseur;
  empreinte: string;
  /** Disjoncteur (FR-023) : l'affectation vient d'être mise en pause. */
  disjoncteurOuvert?: boolean;
  /** Compteur d'échecs consécutifs après application du disjoncteur. */
  echecsConsecutifs?: number;
}

const importVide = (): ResultatImportReservationsFournisseur => ({
  total: 0,
  crees: 0,
  misAJour: 0,
  annules: 0,
  deja: 0,
  conflits: 0,
  ignores: 0,
  details: [],
});

export class SynchroniserFournisseur {
  constructor(
    private readonly fournisseurs: FournisseurRepository,
    private readonly reservations: ReservationRepository,
    private readonly blocages: BlocageRepository,
    private readonly tarifs: TarifRepository,
    private readonly restrictions: RestrictionSejourRepository,
    private readonly importer: ImporterReservationsFournisseur,
    private readonly creerFournisseur: (
      code: CodeFournisseur,
    ) => FournisseurCanal | null,
    private readonly logements?: LogementRepository,
    private readonly plans?: PlanTarifaireRepository,
    private readonly tenants?: TenantRepository,
    /** Optionnel : règles de prix par canal, appliquées avant le push ARI. */
    private readonly canaux?: CanalRepository,
    /** Optionnel : gap nights et plancher du logement. */
    private readonly tarification?: TarificationRepository,
  ) {}

  private deps(): DepsSynchroniserFournisseur {
    return {
      fournisseurs: this.fournisseurs,
      reservations: this.reservations,
      blocages: this.blocages,
      tarifs: this.tarifs,
      restrictions: this.restrictions,
      importer: this.importer,
      creerFournisseur: this.creerFournisseur,
      logements: this.logements,
      plans: this.plans,
      tenants: this.tenants,
      canaux: this.canaux,
      tarification: this.tarification,
    };
  }

  /**
   * Applique le disjoncteur (FR-023) après une synchronisation et renvoie
   * la décision appliquée (null si l'affectation a disparu ou si la
   * connexion owner est absente).
   */
  private async appliquerDisjoncteur(
    input: AppelSync,
    effet: "succes" | "echec" | "neutre",
  ): Promise<{ ouvert: boolean; echecsConsecutifs: number } | null> {
    return this.fournisseurs.appliquerDisjoncteur(
      input.tenantId,
      input.logementId,
      {
        effet,
        seuil: input.seuilDisjoncteur ?? SEUIL_DISJONCTEUR_DEFAUT,
      },
    );
  }

  async executer(
    input: SynchroniserFournisseurInput,
  ): Promise<ResultatSyncFournisseur> {
    const deps = this.deps();
    const contexteOuRetour = await preparerContexte(deps, input);
    if (contexteOuRetour.genre === "resultats") {
      return {
        statut: contexteOuRetour.statut,
        message: contexteOuRetour.message,
        disponibilites: 0,
        tarifs: 0,
        restrictions: 0,
        import: importVide(),
        empreinte: "",
      };
    }
    const {
      affectation,
      code,
      fournisseur,
      externalPropertyId,
      plansTarifaires,
      cutoffJours,
      bufferJours,
      ventesSuspendues,
    } = contexteOuRetour;
    const fenetre = fenetreSync(code, input);
    const lecture = await lireReservationsFournisseur(
      deps,
      input,
      { code, fournisseur, externalPropertyId, affectation },
      fenetre,
      importVide,
    );

    if (lecture.erreurLecture) {
      const message = `Lecture des réservations impossible : ${lecture.erreurLecture}. ARI non poussé pour éviter d’ouvrir des dates vendues.`;
      await deps.fournisseurs.enregistrerSync(input.tenantId, input.logementId, {
        statut: "partiel",
        message,
        empreinte: null,
      });
      // La lecture est en échec côté fournisseur (réseau/HTTP après
      // retries) : c'est une défaillance transitoire, elle compte pour le
      // disjoncteur (FR-023).
      const disjoncteur = await this.appliquerDisjoncteur(input, "echec");
      return {
        statut: "partiel",
        message,
        disponibilites: 0,
        tarifs: 0,
        restrictions: 0,
        import: lecture.import,
        empreinte: "",
        disjoncteurOuvert: Boolean(disjoncteur?.ouvert),
        echecsConsecutifs: disjoncteur?.echecsConsecutifs,
      };
    }

    const etat = await calculerEtatAri(
      deps,
      input,
      {
        affectation,
        code,
        externalPropertyId,
        plansTarifaires,
        cutoffJours,
        bufferJours,
        ventesSuspendues,
      },
      fenetre,
      lecture,
    );
    const deltas = await calculerDeltas(
      fournisseur,
      input,
      { externalPropertyId },
      fenetre,
      etat,
    );
    const empreinte = etat.empreinte;

    if (
      !input.force &&
      !lecture.erreurLecture &&
      !lecture.erreurImport &&
      deltas.total === 0 &&
      affectation.dernierStatut === "ok" &&
      affectation.derniereEmpreinte === empreinte
    ) {
      await deps.fournisseurs.enregistrerSync(input.tenantId, input.logementId, {
        statut: "ok",
        message: "Aucun changement ARI.",
        empreinte,
      });
      const disjoncteur = await this.appliquerDisjoncteur(input, "succes");
      return {
        statut: "inchange",
        message: "Aucun changement ARI.",
        disponibilites: 0,
        tarifs: 0,
        restrictions: 0,
        import: lecture.import,
        empreinte,
        disjoncteurOuvert: Boolean(disjoncteur?.ouvert),
        echecsConsecutifs: disjoncteur?.echecsConsecutifs,
      };
    }

    try {
      let statut: StatutSyncFournisseur = "ok";
      const notes: string[] = [];
      if (deltas.erreurDelta) {
        notes.push(
          `État distant ARI illisible (${deltas.erreurDelta.slice(0, 160)}) : état complet poussé.`,
        );
      }
      if (lecture.erreurImport) {
        statut = "partiel";
        notes.push(
          `Import local des réservations incomplet : ${lecture.erreurImport}`,
        );
      }
      if (lecture.import.conflits > 0) {
        // Un import en échec rend `lecture.import` vide (aucun conflit) :
        // ici le statut est donc encore « ok ».
        statut = "partiel";
        notes.push(
          `${lecture.import.conflits} réservation(s) OTA en conflit : dates bloquées mais import local à arbitrer.`,
        );
      }

      let disponibilitesPoussees = 0;
      let tarifsPousses = 0;
      let restrictionsPoussees = 0;

      if (fournisseur.mode === "lecture_seule") {
        statut = statut === "ok" ? "lecture_seule" : statut;
        notes.push("Fournisseur en lecture seule : aucun ARI poussé.");
      } else {
        const dispo = await pousserDisponibilites(
          fournisseur,
          { code },
          etat,
          deltas,
          statut,
        );
        statut = dispo.statut;
        notes.push(...dispo.notes);
        disponibilitesPoussees = dispo.pousses;

        const tarifs = await pousserTarifs(
          fournisseur,
          { code, affectation },
          etat,
          deltas,
          statut,
        );
        statut = tarifs.statut;
        notes.push(...tarifs.notes);
        tarifsPousses += tarifs.pousses;

        const restrictions = await pousserRestrictions(
          fournisseur,
          { code, affectation },
          etat,
          deltas,
          statut,
        );
        statut = restrictions.statut;
        notes.push(...restrictions.notes);
        restrictionsPoussees += restrictions.pousses;

        const plans = await pousserPlans(
          fournisseur,
          { affectation, externalPropertyId, plansTarifaires },
          etat,
          statut,
        );
        statut = plans.statut;
        notes.push(...plans.notes);
        tarifsPousses += plans.tarifs;
        restrictionsPoussees += plans.restrictions;
      }

      const message = notes.length > 0 ? notes.join(" ") : null;
      await deps.fournisseurs.enregistrerSync(input.tenantId, input.logementId, {
        statut,
        message,
        empreinte: statut === "ok" ? empreinte : null,
      });
      // Un « partiel » d'ici vient d'un mapping, d'un conflit ou d'une
      // capacité : le rejouer ne le résoudrait pas, donc effet neutre.
      const disjoncteur = await this.appliquerDisjoncteur(
        input,
        effetDisjoncteur(statut),
      );
      return {
        statut,
        message,
        disponibilites: disponibilitesPoussees,
        tarifs: tarifsPousses,
        restrictions: restrictionsPoussees,
        import: lecture.import,
        empreinte,
        disjoncteurOuvert: Boolean(disjoncteur?.ouvert),
        echecsConsecutifs: disjoncteur?.echecsConsecutifs,
      };
    } catch (erreur) {
      const message = messageErreur(erreur);
      await deps.fournisseurs.enregistrerSync(input.tenantId, input.logementId, {
        statut: "erreur",
        message,
        empreinte: null,
      });
      // L'échec de push est une défaillance fournisseur : il compte pour le
      // disjoncteur. Une erreur de comptage ne doit pas masquer l'erreur
      // d'origine, qui reste celle remontée à l'appelant.
      await this.appliquerDisjoncteur(input, "echec").catch(() => null);
      throw erreur;
    }
  }
}
