/**
 * Orchestration de la synchronisation fournisseur (spec 011, T031).
 *
 * `SynchroniserFournisseur.executer` (complexité 112) est découpé ici en
 * handlers nommés, chacun ≤ 25 de complexité cyclomatique :
 * - `preparerContexte` : validation de l'affectation, résolutions logement /
 *   tenant / plans, garde-fous de configuration (retours `configuration_incomplete`
 *   inchangés, en écriture `enregistrerSync` comprise) ;
 * - `lireReservationsFournisseur` : lecture distante + import local idempotent
 *   (échecs conservés séparément, jamais mélangés) ;
 * - `calculerEtatAri` : chargement des données locales, prix de canal, plans
 *   tarifaires et construction des calendriers ARI ;
 * - `calculerDeltas` : lecture de l'état distant et diffs par type d'événement ;
 * - `pousserDisponibilites`, `pousserTarifs`, `pousserRestrictions`,
 *   `pousserPlans` : pousse ARI par événement, chacun avec ses notes de
 *   dégradation (statut « partiel » / « configuration_incomplete » inchangés).
 *
 * La classe `SynchroniserFournisseur` garde son API publique et assemble ces
 * handlers ; le garde-fou disjoncteur (FR-023) reste sur la classe.
 */

import { createHash } from "node:crypto";
import {
  disponibilitesDifferentes,
  restrictionsDifferentes,
  tarifsDifferents,
} from "@/domain/ari-diff";
import { ajouterJours, dateIsoValide } from "@/domain/calendrier";
import { ErreurMetier } from "@/domain/erreurs";
import type { CodeFournisseur } from "@/domain/fournisseur";
import { sejourValide } from "@/domain/planning";
import {
  fusionnerRestrictionsPlan,
  fusionnerTarifsPlan,
} from "@/domain/plan-tarifaire";
import { appliquerPrixCanal } from "@/domain/tarification";
import {
  construireCalendrierAri,
  construireRestrictionsAri,
} from "@/domain/synchronisation-fournisseur";
import type { AffectationFournisseur } from "../ports/fournisseur-repository";
import type { FournisseurRepository } from "../ports/fournisseur-repository";
import type { LogementRepository } from "../ports/logement-repository";
import type { PlanTarifaireRepository } from "../ports/plan-tarifaire-repository";
import type { TenantRepository } from "../ports/tenant-repository";
import type { BlocageRepository } from "../ports/blocage-repository";
import type { CanalRepository } from "../ports/canal-repository";
import type {
  DisponibiliteJour,
  FournisseurCanal,
  ReservationExterne,
  RestrictionJour,
  TarifJour,
} from "../ports/fournisseur-canal";
import type { ReservationRepository } from "../ports/reservation-repository";
import type { RestrictionSejourRepository } from "../ports/restriction-sejour-repository";
import type { TarifRepository } from "../ports/tarif-repository";
import type { TarificationRepository } from "../ports/tarification-repository";
import type { ResultatImportReservationsFournisseur } from "./importer-reservations-fournisseur";
import type { StatutSyncFournisseur } from "./synchroniser-fournisseur";

export interface DepsSynchroniserFournisseur {
  fournisseurs: FournisseurRepository;
  reservations: ReservationRepository;
  blocages: BlocageRepository;
  tarifs: TarifRepository;
  restrictions: RestrictionSejourRepository;
  importer: {
    executer: (input: {
      tenantId: string;
      logementId: string;
      fournisseurCode: CodeFournisseur;
      externalPropertyId: string;
      externalRoomTypeId?: string | null;
      reservations: readonly ReservationExterne[];
    }) => Promise<ResultatImportReservationsFournisseur>;
  };
  creerFournisseur: (code: CodeFournisseur) => FournisseurCanal | null;
  logements?: LogementRepository;
  plans?: PlanTarifaireRepository;
  tenants?: TenantRepository;
  canaux?: CanalRepository;
  tarification?: TarificationRepository;
}

export interface AppelSync {
  tenantId: string;
  logementId: string;
  maintenant: string;
  horizonJours?: number;
  joursPasse?: number;
  cutoffJours?: number;
  bufferJours?: number;
  force?: boolean;
  seuilDisjoncteur?: number;
}

export type ContexteSync = {
  affectation: AffectationFournisseur;
  code: CodeFournisseur;
  fournisseur: FournisseurCanal;
  externalPropertyId: string;
  plansTarifaires: Awaited<
    ReturnType<
      NonNullable<DepsSynchroniserFournisseur["plans"]>["listerParLogement"]
    >
  >;
  cutoffJours: number;
  bufferJours: number;
  ventesSuspendues: boolean;
};

export type RetourConfiguration =
  | {
      genre: "resultats";
      statut: "configuration_incomplete";
      message: string;
    }
  | ({ genre: "pret" } & ContexteSync);

/** Un statut déjà dégradé n'est jamais remonté par une note supplémentaire. */
export function auMoinsPartiel(
  statut: StatutSyncFournisseur,
): StatutSyncFournisseur {
  return statut === "ok" ? "partiel" : statut;
}

export function messageErreur(erreur: unknown): string {
  if (erreur instanceof ErreurMetier) return erreur.message;
  if (erreur instanceof Error) return erreur.message;
  return "Erreur fournisseur inconnue.";
}

async function enregistrerConfiguration(
  deps: DepsSynchroniserFournisseur,
  input: AppelSync,
  message: string,
): Promise<RetourConfiguration> {
  await deps.fournisseurs.enregistrerSync(input.tenantId, input.logementId, {
    statut: "configuration_incomplete",
    message,
    empreinte: null,
  });
  return { genre: "resultats", statut: "configuration_incomplete", message };
}

/**
 * Phase 1 : affectation, résolutions et garde-fous de configuration.
 * Reproduit à l'identique les retours précoces historiques (T177 multi-plans,
 * fournisseur absent, propriété externe ou chambre manquante).
 */
export async function preparerContexte(
  deps: DepsSynchroniserFournisseur,
  input: AppelSync,
): Promise<RetourConfiguration> {
  const affectation = await deps.fournisseurs.trouverAffectation(
    input.tenantId,
    input.logementId,
  );
  if (!affectation || !affectation.actif) {
    throw new ErreurMetier(
      "FOURNISSEUR_INVALIDE",
      "Aucun fournisseur actif n’est affecté à ce logement.",
    );
  }

  const logement = deps.logements
    ? await deps.logements.trouverParId(input.tenantId, input.logementId)
    : null;
  const tenant = deps.tenants
    ? await deps.tenants.trouver(input.tenantId)
    : null;
  const ventesSuspendues = tenant?.ventesSuspendues ?? false;
  const cutoffJours = input.cutoffJours ?? logement?.cutoffJours ?? 0;
  const bufferJours = input.bufferJours ?? logement?.bufferJours ?? 0;
  const code = affectation.fournisseurCode;
  const plansTarifaires =
    code === "channex" && deps.plans
      ? await deps.plans.listerParLogement(
          input.tenantId,
          input.logementId,
          true,
        )
      : [];
  const activations = await deps.fournisseurs.listerActivations();
  if (activations && !activations.some((a) => a.code === code && a.actif)) {
    throw new ErreurMetier(
      "FOURNISSEUR_INVALIDE",
      `Le fournisseur ${code} est désactivé par le super-admin.`,
    );
  }

  // T177 : dès qu'un logement a plusieurs plans actifs, chaque plan doit
  // porter son rate_plan_id. Sans cela, deux plans se disputeraient le même
  // tarif chez le fournisseur.
  if (
    plansTarifaires.length > 1 &&
    plansTarifaires.some((plan) => !plan.externalRatePlanId)
  ) {
    return enregistrerConfiguration(
      deps,
      input,
      "Plusieurs plans tarifaires sont actifs : chaque plan doit avoir un rate_plan_id avant toute synchronisation.",
    );
  }
  const fournisseur = deps.creerFournisseur(code);
  if (!fournisseur) {
    await deps.fournisseurs.enregistrerSync(input.tenantId, input.logementId, {
      statut: "erreur",
      message: "Fournisseur non configuré côté serveur (clé absente).",
      empreinte: null,
    });
    throw new ErreurMetier(
      "FOURNISSEUR_INDISPONIBLE",
      `Les clés serveur de ${code} sont absentes.`,
    );
  }

  const externalPropertyId = affectation.externalPropertyId?.trim();
  if (!externalPropertyId) {
    return enregistrerConfiguration(
      deps,
      input,
      "Identifiant de propriété externe manquant : synchronisation impossible.",
    );
  }

  if (
    (code === "beds24" || code === "channex" || code === "nobeds") &&
    !affectation.externalRoomTypeId
  ) {
    return enregistrerConfiguration(
      deps,
      input,
      `${code} exige l’identifiant de chambre (room_id) avant toute synchronisation.`,
    );
  }

  return {
    genre: "pret",
    affectation,
    code,
    fournisseur,
    externalPropertyId,
    plansTarifaires,
    cutoffJours,
    bufferJours,
    ventesSuspendues,
  };
}

export interface FenetreSync {
  /** Fin de la fenêtre ARI (maintenant + horizon borné par fournisseur). */
  fin: string;
  /** Début de la fenêtre d'import passé. */
  passe: string;
}

export function fenetreSync(
  code: CodeFournisseur,
  input: AppelSync,
): FenetreSync {
  // Nobeds expose une écriture jour par jour : on borne l'horizon pour
  // éviter des centaines d'appels par cycle. Les autres API sont batchées.
  const horizonMax = code === "nobeds" ? 90 : 730;
  const horizon = Math.max(
    1,
    Math.min(horizonMax, input.horizonJours ?? 365),
  );
  return {
    fin: ajouterJours(input.maintenant, horizon),
    passe: ajouterJours(
      input.maintenant,
      -Math.max(1, Math.min(730, input.joursPasse ?? 365)),
    ),
  };
}

export interface LectureFournisseur {
  /** Réservations distantes ayant passé le filtre ARI historique. */
  externesAri: readonly ReservationExterne[];
  import: ResultatImportReservationsFournisseur;
  erreurLecture: string | null;
  erreurImport: string | null;
}

/**
 * Phase 2 : lecture distante des réservations puis import local idempotent.
 * Même si l'import local échoue ou entre en conflit, ces séjours OTA doivent
 * bloquer l'ARI : sinon on rouvrirait des dates déjà vendues.
 */
export async function lireReservationsFournisseur(
  deps: DepsSynchroniserFournisseur,
  input: AppelSync,
  contexte: {
    code: CodeFournisseur;
    fournisseur: FournisseurCanal;
    externalPropertyId: string;
    affectation: AffectationFournisseur;
  },
  fenetre: FenetreSync,
  importVide: () => ResultatImportReservationsFournisseur,
): Promise<LectureFournisseur> {
  let resultatImport = importVide();
  let erreurLecture: string | null = null;
  let erreurImport: string | null = null;
  let externesAri: readonly ReservationExterne[] = [];
  let externes: readonly ReservationExterne[] | null = null;
  try {
    externes = await contexte.fournisseur.recupererReservations(
      fenetre.passe,
      fenetre.fin,
      contexte.externalPropertyId,
    );
    externesAri = externes.filter(
      (externe) =>
        externe.externalPropertyId === contexte.externalPropertyId &&
        (!contexte.affectation.externalRoomTypeId ||
          !externe.externalRoomTypeId ||
          externe.externalRoomTypeId === contexte.affectation.externalRoomTypeId) &&
        externe.statut !== "annulee" &&
        dateIsoValide(externe.arrivee) &&
        dateIsoValide(externe.depart) &&
        sejourValide(externe.arrivee, externe.depart),
    );
  } catch (erreur) {
    erreurLecture = messageErreur(erreur);
  }
  if (externes) {
    try {
      resultatImport = await deps.importer.executer({
        tenantId: input.tenantId,
        logementId: input.logementId,
        fournisseurCode: contexte.code,
        externalPropertyId: contexte.externalPropertyId,
        externalRoomTypeId: contexte.affectation.externalRoomTypeId,
        reservations: externes,
      });
    } catch (erreur) {
      erreurImport = messageErreur(erreur);
    }
  }
  return { externesAri, import: resultatImport, erreurLecture, erreurImport };
}

export interface JeuPlan {
  planId: string;
  externalRatePlanId: string;
  tarifs: ReturnType<typeof construireCalendrierAri>["tarifs"];
  restrictions: ReturnType<typeof construireRestrictionsAri>;
}

export interface EtatAri {
  disponibilites: DisponibiliteJour[];
  tarifsAri: TarifJour[];
  restrictionsAri: RestrictionJour[];
  jeuxPlans: JeuPlan[];
  empreinte: string;
  calendrier: ReturnType<typeof construireCalendrierAri>;
}

type CanalCible = { mode: "regle" | "fixe"; valeur: number } | null;

function canalCible(
  canauxLogement: Awaited<
    ReturnType<NonNullable<DepsSynchroniserFournisseur["canaux"]>["lister"]>
  >,
  externalRatePlanId?: string | null,
): CanalCible {
  const actifs = canauxLogement.filter((canal) => canal.actif);
  const identifiant = externalRatePlanId?.trim().toLowerCase();
  if (identifiant) {
    const parPlan = actifs.find(
      (canal) =>
        canal.externalListingId?.trim().toLowerCase() === identifiant ||
        canal.cle.toLowerCase() === identifiant,
    );
    if (parPlan) {
      return { mode: parPlan.prixMode, valeur: parPlan.prixValeur };
    }
  }
  // Aucun canal ne correspond au rate plan : pas de règle de prix
  // appliquée. Mapper un canal OTA au hasard fausserait le prix poussé.
  return null;
}

function avecPrixCanal(
  liste: readonly { date: string; prixCentimes: number }[],
  canal: CanalCible,
) {
  return liste.map((tarif) => ({
    ...tarif,
    prixCentimes: appliquerPrixCanal(tarif.prixCentimes, canal),
  }));
}

/**
 * Phase 3 : état local complet (occupations, tarifs de canal, plans) et
 * construction des jeux ARI poussables + empreinte de version.
 */
export async function calculerEtatAri(
  deps: DepsSynchroniserFournisseur,
  input: AppelSync,
  contexte: {
    affectation: AffectationFournisseur;
    code: CodeFournisseur;
    externalPropertyId: string;
    plansTarifaires: ContexteSync["plansTarifaires"];
    cutoffJours: number;
    bufferJours: number;
    ventesSuspendues: boolean;
  },
  fenetre: FenetreSync,
  lecture: LectureFournisseur,
): Promise<EtatAri> {
  const { fin } = fenetre;
  const { tenants: _tenants, ...reste } = deps;
  void _tenants;
  const [reservations, blocages, tarifs, restrictions] = await Promise.all([
    deps.reservations.listerParMois(input.tenantId, input.maintenant, fin),
    deps.blocages.listerParMois(input.tenantId, input.maintenant, fin),
    deps.tarifs.listerParMois(
      input.tenantId,
      input.logementId,
      input.maintenant,
      ajouterJours(fin, -1),
    ),
    deps.restrictions.listerParPeriode(
      input.tenantId,
      input.logementId,
      input.maintenant,
      ajouterJours(fin, -1),
    ),
  ]);

  const [canauxLogement, reglesGap, plancherCentimes] = await Promise.all([
    deps.canaux
      ? deps.canaux.lister(input.tenantId, input.logementId)
      : Promise.resolve([]),
    deps.tarification
      ? deps.tarification.listerReglesGap(input.tenantId, input.logementId)
      : Promise.resolve([]),
    deps.tarification
      ? deps.tarification.lirePlancher(input.tenantId, input.logementId)
      : Promise.resolve(0),
  ]);

  const tarifsBase = avecPrixCanal(
    tarifs.map((tarif) => ({
      date: tarif.date,
      prixCentimes: tarif.prixCentimes,
    })),
    canalCible(
      canauxLogement as Awaited<
        ReturnType<
          NonNullable<DepsSynchroniserFournisseur["canaux"]>["lister"]
        >
      >,
      contexte.affectation.externalRatePlanId,
    ),
  );

  const occupations = [
    // Un arrêt commercial global doit fermer aussi les canaux : sinon une
    // réservation OTA peut encore arriver pendant la suspension.
    ...(contexte.ventesSuspendues
      ? [{ debut: input.maintenant, fin }]
      : []),
    ...lecture.externesAri.map((externe) => ({
      debut: externe.arrivee,
      fin: externe.depart,
    })),
    ...reservations
      .filter(
        (reservation) =>
          reservation.logementId === input.logementId &&
          reservation.statut !== "annulee",
      )
      .map((reservation) => ({
        debut: reservation.debut,
        fin: reservation.fin,
      })),
    ...blocages
      .filter((blocage) => blocage.logementId === input.logementId)
      .map((blocage) => ({ debut: blocage.debut, fin: blocage.fin })),
  ];

  const calendrier = construireCalendrierAri({
    debut: input.maintenant,
    fin,
    occupations,
    tarifs: tarifsBase,
    cutoffJours: contexte.cutoffJours,
    bufferJours: contexte.bufferJours,
    reglesGap,
    plancherCentimes,
  });

  const restrictionsAri = construireRestrictionsAri({
    debut: input.maintenant,
    fin,
    restrictions,
    externalPropertyId: contexte.externalPropertyId,
    externalRoomTypeId: contexte.affectation.externalRoomTypeId,
    externalRatePlanId: contexte.affectation.externalRatePlanId,
  });

  const jeuxPlans: JeuPlan[] = [];
  for (const plan of contexte.plansTarifaires) {
    if (!plan.externalRatePlanId) continue;
    const [tarifsPlan, restrictionsPlan] = await Promise.all([
      deps.tarifs.listerParMois(
        input.tenantId,
        input.logementId,
        input.maintenant,
        ajouterJours(fin, -1),
        plan.id,
      ),
      deps.restrictions.listerParPeriode(
        input.tenantId,
        input.logementId,
        input.maintenant,
        ajouterJours(fin, -1),
        plan.id,
      ),
    ]);
    const tarifsEffectifs = avecPrixCanal(
      fusionnerTarifsPlan(
        tarifsBase,
        tarifsPlan.map((tarif) => ({
          date: tarif.date,
          prixCentimes: tarif.prixCentimes,
        })),
        plan.mode,
        plan.ajustementPourcentage,
      ),
      canalCible(
        canauxLogement as Awaited<
          ReturnType<
            NonNullable<DepsSynchroniserFournisseur["canaux"]>["lister"]
          >
        >,
        plan.externalRatePlanId,
      ),
    );
    const restrictionsEffectives = fusionnerRestrictionsPlan(
      restrictions,
      restrictionsPlan,
      plan.mode === "derive" && plan.heriteRestrictions,
    );
    const calendrierPlan = construireCalendrierAri({
      debut: input.maintenant,
      fin,
      occupations,
      tarifs: tarifsEffectifs,
      reglesGap,
      plancherCentimes,
    });
    jeuxPlans.push({
      planId: plan.id,
      externalRatePlanId: plan.externalRatePlanId,
      tarifs: calendrierPlan.tarifs,
      restrictions: construireRestrictionsAri({
        debut: input.maintenant,
        fin,
        restrictions: restrictionsEffectives,
        externalPropertyId: contexte.externalPropertyId,
        externalRoomTypeId: contexte.affectation.externalRoomTypeId,
        externalRatePlanId: plan.externalRatePlanId,
      }),
    });
  }

  const disponibilites: DisponibiliteJour[] = calendrier.disponibilites.map(
    (jour) => ({
      externalPropertyId: contexte.externalPropertyId,
      externalRoomTypeId: contexte.affectation.externalRoomTypeId,
      date: jour.date,
      disponible: jour.disponible,
      prixCentimes: contexte.code === "nobeds" ? jour.prixCentimes : null,
    }),
  );

  const tarifsAri: TarifJour[] = calendrier.tarifs.map((tarif) => ({
    externalPropertyId: contexte.externalPropertyId,
    externalRoomTypeId: contexte.affectation.externalRoomTypeId,
    externalRatePlanId: contexte.affectation.externalRatePlanId,
    date: tarif.date,
    prixCentimes: tarif.prixCentimes,
    devise: "EUR",
  }));

  const empreinte = createHash("sha256")
    .update(
      JSON.stringify({
        code: contexte.code,
        externalPropertyId: contexte.externalPropertyId,
        externalRoomTypeId: contexte.affectation.externalRoomTypeId,
        externalRatePlanId: contexte.affectation.externalRatePlanId,
        disponibilites: calendrier.disponibilites,
        tarifs: calendrier.tarifs,
        restrictions: restrictionsAri,
        plans: jeuxPlans,
        plansSansMapping: contexte.plansTarifaires
          .filter((plan) => !plan.externalRatePlanId)
          .map((plan) => plan.id),
      }),
    )
    .digest("hex");

  void reste;
  return {
    disponibilites,
    tarifsAri,
    restrictionsAri,
    jeuxPlans,
    empreinte,
    calendrier,
  };
}

export interface DeltasAri {
  disponibilites: DisponibiliteJour[] | null;
  tarifs: TarifJour[] | null;
  restrictions: RestrictionJour[] | null;
  erreurDelta: string | null;
  total: number;
}

/**
 * Phase 4 : état distant ARI lu et diffs par type d'événement. En lecture
 * seule, aucun état distant n'est lu (comportement historique).
 */
export async function calculerDeltas(
  fournisseur: FournisseurCanal,
  input: AppelSync,
  contexte: {
    externalPropertyId: string;
  },
  fenetre: FenetreSync,
  etat: EtatAri,
): Promise<DeltasAri> {
  let disponibilitesDelta: DisponibiliteJour[] | null = null;
  let tarifsDelta: TarifJour[] | null = null;
  let restrictionsDelta: RestrictionJour[] | null = null;
  let erreurDelta: string | null = null;
  if (fournisseur.mode !== "lecture_seule") {
    try {
      const [distantesDispo, distantsTarifs, distantesRestrictions] =
        await Promise.all([
          fournisseur.lireDisponibilites?.(
            input.maintenant,
            fenetre.fin,
            contexte.externalPropertyId,
          ),
          fournisseur.lireTarifs?.(
            input.maintenant,
            fenetre.fin,
            contexte.externalPropertyId,
          ),
          fournisseur.lireRestrictions?.(
            input.maintenant,
            fenetre.fin,
            contexte.externalPropertyId,
          ),
        ]);
      if (distantesDispo) {
        disponibilitesDelta = disponibilitesDifferentes(
          etat.disponibilites,
          distantesDispo,
        );
      }
      if (distantsTarifs) {
        tarifsDelta = tarifsDifferents(etat.tarifsAri, distantsTarifs);
      }
      if (distantesRestrictions) {
        restrictionsDelta = restrictionsDifferentes(
          etat.restrictionsAri,
          distantesRestrictions,
        );
      }
    } catch (erreur) {
      erreurDelta = erreur instanceof Error ? erreur.message : String(erreur);
    }
  }
  const total =
    (disponibilitesDelta?.length ?? 0) +
    (tarifsDelta?.length ?? 0) +
    (restrictionsDelta?.length ?? 0);
  return {
    disponibilites: disponibilitesDelta,
    tarifs: tarifsDelta,
    restrictions: restrictionsDelta,
    erreurDelta,
    total,
  };
}

export interface PousseEvenement {
  statut: StatutSyncFournisseur;
  notes: string[];
  pousses: number;
}

/** Pousse des disponibilités (événement ARI), garde-fous Nobeds compris. */
export async function pousserDisponibilites(
  fournisseur: FournisseurCanal,
  contexte: {
    code: CodeFournisseur;
  },
  etat: EtatAri,
  deltas: DeltasAri,
  statutInitial: StatutSyncFournisseur,
): Promise<PousseEvenement> {
  let statut = statutInitial;
  const notes: string[] = [];
  let pousses = 0;
  if (!fournisseur.capacites.ecritureDisponibilites) {
    statut = auMoinsPartiel(statut);
    notes.push("Ce fournisseur n’accepte pas l’écriture des disponibilités.");
    return { statut, notes, pousses };
  }
  const poussables = deltas.disponibilites ?? etat.disponibilites;
  if (contexte.code === "nobeds") {
    const manquants = etat.calendrier.disponibilites.filter(
      (jour) => jour.prixCentimes === null,
    ).length;
    if (manquants > 0) {
      notes.push(
        `${manquants} jour(s) sans tarif : Nobeds exige un prix pour écrire la disponibilité.`,
      );
      return { statut: "configuration_incomplete", notes, pousses };
    }
  }
  await fournisseur.pousserDisponibilites(poussables);
  pousses = poussables.length;
  return { statut, notes, pousses };
}

/** Pousse des tarifs (événement ARI), garde Channex rate_plan compris. */
export async function pousserTarifs(
  fournisseur: FournisseurCanal,
  contexte: {
    code: CodeFournisseur;
    affectation: AffectationFournisseur;
  },
  etat: EtatAri,
  deltas: DeltasAri,
  statutInitial: StatutSyncFournisseur,
): Promise<PousseEvenement> {
  let statut = statutInitial;
  const notes: string[] = [];
  if (!fournisseur.capacites.ecritureTarifs) {
    statut = auMoinsPartiel(statut);
    notes.push("Ce fournisseur n’accepte pas l’écriture des tarifs.");
    return { statut, notes, pousses: 0 };
  }
  const poussables =
    (contexte.code === "channex" && !contexte.affectation.externalRatePlanId) ||
    contexte.code === "nobeds"
      ? []
      : (deltas.tarifs ?? etat.tarifsAri);
  if (poussables.length > 0 && statut !== "configuration_incomplete") {
    await fournisseur.pousserTarifs(poussables);
    return { statut, notes, pousses: poussables.length };
  }
  if (
    contexte.code === "channex" &&
    !contexte.affectation.externalRatePlanId &&
    etat.tarifsAri.length > 0 &&
    etat.jeuxPlans.length === 0
  ) {
    statut = auMoinsPartiel(statut);
    notes.push(
      "Plan tarifaire Channex (rate_plan_id) manquant : tarifs non poussés.",
    );
  }
  return { statut, notes, pousses: 0 };
}

/** Pousse des restrictions (événement ARI), adaptations Smoobu/Channex comprises. */
export async function pousserRestrictions(
  fournisseur: FournisseurCanal,
  contexte: {
    code: CodeFournisseur;
    affectation: AffectationFournisseur;
  },
  etat: EtatAri,
  deltas: DeltasAri,
  statutInitial: StatutSyncFournisseur,
): Promise<PousseEvenement> {
  let statut = statutInitial;
  const notes: string[] = [];
  let poussables: RestrictionJour[] = deltas.restrictions ?? etat.restrictionsAri;

  if (contexte.code === "smoobu") {
    const ctaIgnorees = etat.restrictionsAri.some(
      (restriction) =>
        restriction.arriveeAutorisee !== undefined ||
        restriction.departAutorisee !== undefined,
    );
    const stopSellIgnore = etat.restrictionsAri.some(
      (restriction) => restriction.stopSell !== undefined,
    );
    if (ctaIgnorees || stopSellIgnore) {
      poussables = etat.restrictionsAri
        .map((restriction) => {
          const copie = { ...restriction };
          delete copie.arriveeAutorisee;
          delete copie.departAutorisee;
          delete copie.stopSell;
          return copie;
        })
        .filter(
          (restriction) =>
            restriction.sejourMin !== undefined ||
            restriction.sejourMax !== undefined,
        );
      statut = auMoinsPartiel(statut);
      const ignorees = [
        ctaIgnorees ? "CTA/CTD" : null,
        stopSellIgnore ? "stop-sell" : null,
      ].filter(Boolean);
      notes.push(
        `Smoobu ne documente pas ${ignorees.join(" ni ")} : seules les durées de séjour sont poussées.`,
      );
    }
  }

  if (
    contexte.code === "channex" &&
    !contexte.affectation.externalRatePlanId &&
    etat.restrictionsAri.length > 0 &&
    etat.jeuxPlans.length === 0
  ) {
    statut = auMoinsPartiel(statut);
    notes.push(
      "Plan tarifaire Channex (rate_plan_id) manquant : restrictions non poussées.",
    );
    poussables = [];
  }

  if (poussables.length > 0 && statut !== "configuration_incomplete") {
    if (!fournisseur.capacites.ecritureRestrictions) {
      statut = auMoinsPartiel(statut);
      notes.push(
        "Ce fournisseur n’accepte pas les restrictions : règles de séjour non poussées.",
      );
      return { statut, notes, pousses: 0 };
    }
    await fournisseur.pousserRestrictions(poussables);
    return { statut, notes, pousses: poussables.length };
  }
  if (
    etat.restrictionsAri.length > 0 &&
    !fournisseur.capacites.ecritureRestrictions
  ) {
    statut = auMoinsPartiel(statut);
    notes.push(
      "Ce fournisseur n’accepte pas les restrictions : règles de séjour non poussées.",
    );
  }
  return { statut, notes, pousses: 0 };
}

/** Pousse des jeux de plans tarifaires (événement ARI), plan par plan. */
export async function pousserPlans(
  fournisseur: FournisseurCanal,
  contexte: {
    affectation: AffectationFournisseur;
    externalPropertyId: string;
    plansTarifaires: ContexteSync["plansTarifaires"];
  },
  etat: EtatAri,
  statutInitial: StatutSyncFournisseur,
): Promise<PousseEvenement & { tarifs: number; restrictions: number }> {
  let statut = statutInitial;
  const notes: string[] = [];
  let tarifsPousses = 0;
  let restrictionsPoussees = 0;

  const plansSansMapping = contexte.plansTarifaires.filter(
    (plan) => !plan.externalRatePlanId,
  );
  if (plansSansMapping.length > 0) {
    statut = auMoinsPartiel(statut);
    notes.push(
      `${plansSansMapping.length} plan(s) tarifaire(s) sans rate_plan_id : ARI non poussé pour ces plans.`,
    );
  }

  for (const jeu of etat.jeuxPlans) {
    const tarifsJour: TarifJour[] = jeu.tarifs.map((tarif) => ({
      externalPropertyId: contexte.externalPropertyId,
      externalRoomTypeId: contexte.affectation.externalRoomTypeId,
      externalRatePlanId: jeu.externalRatePlanId,
      date: tarif.date,
      prixCentimes: tarif.prixCentimes,
      devise: "EUR",
    }));
    if (
      fournisseur.capacites.ecritureTarifs &&
      tarifsJour.length > 0 &&
      statut !== "configuration_incomplete"
    ) {
      await fournisseur.pousserTarifs(tarifsJour);
      tarifsPousses += tarifsJour.length;
    }
    if (
      fournisseur.capacites.ecritureRestrictions &&
      jeu.restrictions.length > 0 &&
      statut !== "configuration_incomplete"
    ) {
      await fournisseur.pousserRestrictions(jeu.restrictions);
      restrictionsPoussees += jeu.restrictions.length;
    }
  }
  return { statut, notes, pousses: tarifsPousses, tarifs: tarifsPousses, restrictions: restrictionsPoussees };
}
