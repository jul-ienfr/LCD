import type { CommandeExtra, Extra } from "@/domain/extra";

export interface CreerExtraData {
  tenantId: string;
  logementId: string | null;
  code: string;
  nom: string;
  description: string | null;
  prixCentimes: number;
}

export interface ExtraRepository {
  creer(data: CreerExtraData): Promise<Extra>;
  listerActifs(tenantId: string): Promise<Extra[]>;
  listerTous(tenantId: string): Promise<Extra[]>;
  /**
   * Une page d'extras, triée par nom (FR-026). `limit` et `offset` viennent
   * de `bornerPage` : le repository ne décide pas des bornes.
   */
  listerPage(
    tenantId: string,
    options: { limit: number; offset: number },
  ): Promise<Extra[]>;
  /** Nombre total d'extras du tenant, pour calculer le nombre de pages. */
  compter(tenantId: string): Promise<number>;
  trouverParId(tenantId: string, id: string): Promise<Extra | null>;
  changerActif(
    tenantId: string,
    id: string,
    actif: boolean,
  ): Promise<Extra | null>;
}

export interface CreerCommandeExtraData {
  tenantId: string;
  reservationId: string;
  extraId: string;
  quantite: number;
  prixUnitaireCentimes: number;
  totalCentimes: number;
  ref: string;
}

export interface ResultatCommandeExtra {
  commande: CommandeExtra;
  cree: boolean;
}

export interface CommandeExtraRepository {
  creer(data: CreerCommandeExtraData): Promise<ResultatCommandeExtra>;
  listerParReservation(
    tenantId: string,
    reservationId: string,
  ): Promise<CommandeExtra[]>;
  listerParTenant(tenantId: string): Promise<CommandeExtra[]>;
  /** Une page de commandes du tenant, de la plus récente à la plus ancienne. */
  listerPage(
    tenantId: string,
    options: { limit: number; offset: number },
  ): Promise<CommandeExtra[]>;
  compter(tenantId: string): Promise<number>;
  /** Lecture d'une commande précise, sans charger tout le tenant. */
  trouverParId(tenantId: string, id: string): Promise<CommandeExtra | null>;
  changerStatut(
    tenantId: string,
    id: string,
    statut: CommandeExtra["statut"],
  ): Promise<CommandeExtra | null>;
}
