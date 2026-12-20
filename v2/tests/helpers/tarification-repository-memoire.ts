import type {
  CreerRegleGapNightData,
  CreerRegleLastMinuteData,
  CreerRemiseSejourData,
  CreerSaisonData,
  TarificationRepository,
} from "@/application/ports/tarification-repository";
import type {
  RegleGapNight,
  RegleLastMinute,
  RegleRemiseSejour,
  Saison,
} from "@/domain/tarification";

export class TarificationRepositoryMemoire implements TarificationRepository {
  readonly saisons: Saison[] = [];
  readonly regles: RegleLastMinute[] = [];
  readonly gaps: RegleGapNight[] = [];
  readonly remises: RegleRemiseSejour[] = [];
  plancher = 0;

  async listerSaisons(
    tenantId: string,
    logementId: string,
  ): Promise<Saison[]> {
    void tenantId;
    return this.saisons.filter(
      (saison) =>
        saison.logementId === null || saison.logementId === logementId,
    );
  }

  async creerSaison(data: CreerSaisonData): Promise<Saison> {
    const saison: Saison = {
      id: `saison-${this.saisons.length + 1}`,
      logementId: data.logementId,
      nom: data.nom,
      debut: data.debut,
      fin: data.fin,
      prixNuitCentimes: data.prixNuitCentimes,
      priorite: data.priorite,
    };
    this.saisons.push(saison);
    return saison;
  }

  async supprimerSaison(
    _tenantId: string,
    saisonId: string,
  ): Promise<boolean> {
    const index = this.saisons.findIndex((saison) => saison.id === saisonId);
    if (index < 0) return false;
    this.saisons.splice(index, 1);
    return true;
  }

  async listerReglesLastMinute(
    tenantId: string,
    logementId: string,
  ): Promise<RegleLastMinute[]> {
    void tenantId;
    return this.regles.filter(
      (regle) =>
        regle.logementId === null || regle.logementId === logementId,
    );
  }

  async creerRegleLastMinute(
    data: CreerRegleLastMinuteData,
  ): Promise<RegleLastMinute> {
    const regle: RegleLastMinute = {
      id: `regle-${this.regles.length + 1}`,
      logementId: data.logementId,
      joursAvant: data.joursAvant,
      remiseBp: data.remiseBp,
      actif: data.actif ?? true,
    };
    this.regles.push(regle);
    return regle;
  }

  async supprimerRegleLastMinute(
    _tenantId: string,
    regleId: string,
  ): Promise<boolean> {
    const index = this.regles.findIndex((regle) => regle.id === regleId);
    if (index < 0) return false;
    this.regles.splice(index, 1);
    return true;
  }

  async listerReglesGap(
    tenantId: string,
    logementId: string,
  ): Promise<RegleGapNight[]> {
    void tenantId;
    return this.gaps.filter(
      (regle) => regle.logementId === null || regle.logementId === logementId,
    );
  }

  async creerRegleGap(data: CreerRegleGapNightData): Promise<RegleGapNight> {
    const regle: RegleGapNight = {
      id: `gap-${this.gaps.length + 1}`,
      logementId: data.logementId,
      nuitsMax: data.nuitsMax,
      remiseBp: data.remiseBp,
      actif: data.actif ?? true,
    };
    this.gaps.push(regle);
    return regle;
  }

  async supprimerRegleGap(
    _tenantId: string,
    regleId: string,
  ): Promise<boolean> {
    const index = this.gaps.findIndex((regle) => regle.id === regleId);
    if (index < 0) return false;
    this.gaps.splice(index, 1);
    return true;
  }

  async listerRemisesSejour(
    tenantId: string,
    logementId: string,
  ): Promise<RegleRemiseSejour[]> {
    void tenantId;
    return this.remises.filter(
      (regle) => regle.logementId === null || regle.logementId === logementId,
    );
  }

  async creerRemiseSejour(
    data: CreerRemiseSejourData,
  ): Promise<RegleRemiseSejour> {
    const regle: RegleRemiseSejour = {
      id: `remise-${this.remises.length + 1}`,
      logementId: data.logementId,
      nuitsMin: data.nuitsMin,
      remiseBp: data.remiseBp,
      actif: data.actif ?? true,
    };
    this.remises.push(regle);
    return regle;
  }

  async supprimerRemiseSejour(
    _tenantId: string,
    regleId: string,
  ): Promise<boolean> {
    const index = this.remises.findIndex((regle) => regle.id === regleId);
    if (index < 0) return false;
    this.remises.splice(index, 1);
    return true;
  }

  async lirePlancher(
    _tenantId: string,
    _logementId: string,
  ): Promise<number> {
    return this.plancher;
  }

  async definirPlancher(
    _tenantId: string,
    _logementId: string,
    plancherCentimes: number,
  ): Promise<void> {
    this.plancher = plancherCentimes;
  }
}
