import type {
  AttributionLogement,
  NiveauAccesLogement,
  PorteeLogements,
} from "@/domain/perimetre";

/**
 * Port du périmètre de logements.
 *
 * Le dépôt ne décide rien : il lit et écrit les faits (portée du compte,
 * groupes, attributions), et le domaine (`src/domain/perimetre.ts`) décide.
 * Une session n'entre jamais ici — seul un `userId` du tenant courant.
 */

export interface GroupeLogements {
  id: string;
  nom: string;
  description: string | null;
  actif: boolean;
  membres: string[];
  logements: { logementId: string; niveau: NiveauAccesLogement }[];
  createdAt: Date;
}

export interface GroupeLogementsData {
  nom: string;
  description: string | null;
  actif: boolean;
}

export interface AttributionUtilisateur {
  logementId: string;
  userId: string;
  niveau: NiveauAccesLogement;
}

export interface PerimetreRepository {
  /** Portée déclarée du compte ; `tenant` par défaut (comptes historiques). */
  porteeUtilisateur(tenantId: string, userId: string): Promise<PorteeLogements>;
  /** Portée de tous les comptes du tenant, en une lecture (écran d'admin). */
  listerPortees(
    tenantId: string,
  ): Promise<{ userId: string; portee: PorteeLogements }[]>;
  definirPortee(
    tenantId: string,
    userId: string,
    portee: PorteeLogements,
  ): Promise<void>;

  /** Attributions directes d'un compte (table `logement_utilisateurs`). */
  attributionsUtilisateur(
    tenantId: string,
    userId: string,
  ): Promise<AttributionUtilisateur[]>;
  /** Toutes les attributions directes du tenant, en une lecture. */
  listerAttributions(tenantId: string): Promise<AttributionUtilisateur[]>;
  attribuerLogement(
    tenantId: string,
    userId: string,
    logementId: string,
    niveau: NiveauAccesLogement,
  ): Promise<void>;
  retirerAttribution(
    tenantId: string,
    userId: string,
    logementId: string,
  ): Promise<void>;

  /** Groupes du tenant, avec leurs membres et leurs logements. */
  listerGroupes(tenantId: string): Promise<GroupeLogements[]>;
  creerGroupe(
    tenantId: string,
    data: GroupeLogementsData,
  ): Promise<GroupeLogements>;
  modifierGroupe(
    tenantId: string,
    groupeId: string,
    data: GroupeLogementsData,
  ): Promise<GroupeLogements | null>;
  supprimerGroupe(tenantId: string, groupeId: string): Promise<boolean>;

  ajouterMembre(
    tenantId: string,
    groupeId: string,
    userId: string,
  ): Promise<void>;
  retirerMembre(
    tenantId: string,
    groupeId: string,
    userId: string,
  ): Promise<void>;
  affecterLogementAuGroupe(
    tenantId: string,
    groupeId: string,
    logementId: string,
    niveau: NiveauAccesLogement,
  ): Promise<void>;
  retirerLogementDuGroupe(
    tenantId: string,
    groupeId: string,
    logementId: string,
  ): Promise<void>;

  /**
   * Attributions effectives d'un compte : les siennes, plus celles des
   * groupes actifs dont il est membre. Portée `tenant` = tableau vide.
   */
  attributionsEffectives(
    tenantId: string,
    userId: string,
  ): Promise<AttributionLogement[]>;
}