import type {
  RegleGapNight,
  RegleLastMinute,
  RegleRemiseSejour,
  Saison,
} from "@/domain/tarification";

export interface CreerSaisonData {
  tenantId: string;
  /** null = tous les logements du tenant. */
  logementId: string | null;
  nom: string;
  debut: string;
  fin: string;
  prixNuitCentimes: number;
  priorite: number;
}

export interface CreerRegleLastMinuteData {
  tenantId: string;
  logementId: string | null;
  joursAvant: number;
  remiseBp: number;
  actif?: boolean;
}

export interface CreerRegleGapNightData {
  tenantId: string;
  logementId: string | null;
  nuitsMax: number;
  remiseBp: number;
  actif?: boolean;
}

export interface CreerRemiseSejourData {
  tenantId: string;
  logementId: string | null;
  nuitsMin: number;
  remiseBp: number;
  actif?: boolean;
}

export interface TarificationRepository {
  listerSaisons(tenantId: string, logementId: string): Promise<Saison[]>;
  creerSaison(data: CreerSaisonData): Promise<Saison>;
  supprimerSaison(tenantId: string, saisonId: string): Promise<boolean>;

  listerReglesLastMinute(
    tenantId: string,
    logementId: string,
  ): Promise<RegleLastMinute[]>;
  creerRegleLastMinute(
    data: CreerRegleLastMinuteData,
  ): Promise<RegleLastMinute>;
  supprimerRegleLastMinute(
    tenantId: string,
    regleId: string,
  ): Promise<boolean>;

  listerReglesGap(
    tenantId: string,
    logementId: string,
  ): Promise<RegleGapNight[]>;
  creerRegleGap(data: CreerRegleGapNightData): Promise<RegleGapNight>;
  supprimerRegleGap(tenantId: string, regleId: string): Promise<boolean>;

  listerRemisesSejour(
    tenantId: string,
    logementId: string,
  ): Promise<RegleRemiseSejour[]>;
  creerRemiseSejour(data: CreerRemiseSejourData): Promise<RegleRemiseSejour>;
  supprimerRemiseSejour(tenantId: string, regleId: string): Promise<boolean>;

  /** Plancher par nuit du logement, 0 = aucun plancher explicite. */
  lirePlancher(tenantId: string, logementId: string): Promise<number>;
  definirPlancher(
    tenantId: string,
    logementId: string,
    plancherCentimes: number,
  ): Promise<void>;
}
