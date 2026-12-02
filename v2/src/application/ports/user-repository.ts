import type { RoleUtilisateur } from "@/domain/utilisateur";

export interface UtilisateurTenant {
  id: string;
  tenantId: string;
  email: string;
  name: string;
  role: string;
  actif: boolean;
  deuxFacteurs?: boolean;
  rcExpireLe?: string | null;
}

export interface CreerUtilisateurData {
  tenantId: string;
  name: string;
  email: string;
  role: RoleUtilisateur;
  password: string;
}

/** Criteres de lecture d'une page de comptes (FR-026). */
export interface FiltreUtilisateurs {
  /** Recherche libre sur le nom et l'e-mail (insensible a la casse). */
  recherche?: string;
  /** Nombre de lignes demandees (deja borne par `bornerPage`). */
  limite: number;
  /** Decalage SQL. */
  decalage: number;
}

export interface UserRepository {
  listerParRole(tenantId: string, role: string): Promise<UtilisateurTenant[]>;
  listerParTenant(tenantId: string): Promise<UtilisateurTenant[]>;
  /**
   * FR-026 : page de comptes bornee cote SQL, avec leur etat 2FA. Jamais le
   * tenant entier en memoire.
   */
  listerPage(
    tenantId: string,
    filtre: FiltreUtilisateurs,
  ): Promise<UtilisateurTenant[]>;
  /** Total de comptes correspondant au filtre (pour la pagination). */
  compter(
    tenantId: string,
    filtre?: { recherche?: string; actif?: boolean; role?: string },
  ): Promise<number>;
  /**
   * Rang (0-base) d'un compte dans l'ordre de la liste paginee (nom, puis
   * e-mail pour departager). `null` s'il n'existe pas dans le tenant. Sert a
   * afficher la page qui contient un compte cible plutot que la page 1.
   * La recherche eventuelle restreint la liste comme `listerPage`.
   */
  rangDuCompte(
    tenantId: string,
    id: string,
    recherche?: string,
  ): Promise<number | null>;
  trouverParId(
    tenantId: string,
    id: string,
  ): Promise<UtilisateurTenant | null>;
  trouverParEmail(email: string): Promise<UtilisateurTenant | null>;
  creer(data: CreerUtilisateurData): Promise<UtilisateurTenant>;
  changerActif(
    tenantId: string,
    id: string,
    actif: boolean,
  ): Promise<UtilisateurTenant | null>;
  changerRole(
    tenantId: string,
    id: string,
    role: RoleUtilisateur,
  ): Promise<UtilisateurTenant | null>;
  reinitialiserMotDePasse(
    tenantId: string,
    id: string,
    password: string,
  ): Promise<boolean>;
  compterActifsParRole(tenantId: string, role: string): Promise<number>;
  aDeuxFacteurs(tenantId: string, id: string): Promise<boolean>;
  supprimerDeuxFacteurs(tenantId: string, id: string): Promise<boolean>;
  definirRcExpireLe(
    tenantId: string,
    id: string,
    rcExpireLe: string | null,
  ): Promise<UtilisateurTenant | null>;
}
