import type { Blocage } from "@/domain/blocage";

export interface CreerBlocageData {
  tenantId: string;
  logementId: string;
  ref: string;
  debut: string;
  fin: string;
  source?: string;
  motif?: string | null;
  /** Spec 008 : qui a posé le blocage ; null pour un import OTA. */
  acteurId?: string | null;
}

export interface ResultatBlocage {
  blocage: Blocage;
  cree: boolean;
}

export interface BlocageRepository {
  creer(data: CreerBlocageData): Promise<ResultatBlocage>;
  trouverParRef(tenantId: string, ref: string): Promise<Blocage | null>;
  chevauche(
    tenantId: string,
    logementId: string,
    debut: string,
    fin: string,
  ): Promise<boolean>;
  listerParMois(
    tenantId: string,
    debut: string,
    fin: string,
  ): Promise<Blocage[]>;
  listerTous(tenantId: string): Promise<Blocage[]>;
}

/**
 * Ce qu'une route a besoin de faire sur un blocage MANUEL : le retrouver pour
 * vérifier qui peut le retirer, puis le supprimer.
 *
 * Séparé de `BlocageRepository` à dessein : l'import ICS n'a jamais besoin de
 * supprimer, et imposer ces deux méthodes à ses doublures de test ne
 * protégerait rien. Un dépôt Drizzle satisfait les deux interfaces.
 */
export interface BlocageManuelRepository {
  trouverParId(tenantId: string, id: string): Promise<Blocage | null>;
  supprimer(tenantId: string, id: string): Promise<boolean>;
}
