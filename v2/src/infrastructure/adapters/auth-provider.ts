import type {
  AuthProvider,
  UtilisateurAuthentifie,
} from "@/application/ports/auth";
import { ErreurMetier } from "@/domain/erreurs";

/**
 * Adapter du port `AuthProvider` au-dessus de Better Auth.
 *
 * `hooks.server.ts` résout déjà la session Better Auth de chaque requête et la
 * pose dans `locals.session`. Cet adapter ne fait donc que la lire et la
 * traduire en `UtilisateurAuthentifie` : il ne rouvre pas de session (pas de
 * second aller-retour en base) et ne touche ni au domaine ni aux cas d'usage.
 *
 * La lecture est injectable : les tests fournissent une session en mémoire,
 * sans base, sans cookie et sans requête HTTP.
 */

export type SessionAuth = NonNullable<App.Locals["session"]>;

export interface OptionsAuthProvider {
  /** Session de la requête courante (défaut : `locals.session`). */
  sessionCourante?: () => Promise<SessionAuth | null>;
}

async function sessionDeLaRequete(): Promise<SessionAuth | null> {
  // Import paresseux : l'adapter reste chargeable et testable hors requête.
  const { getRequestEvent } = await import("$app/server");
  return getRequestEvent().locals.session ?? null;
}

/**
 * Traduit une session Better Auth en utilisateur métier.
 * Un compte désactivé ou une session sans tenant n'est pas authentifié : le
 * reste du produit suppose un tenant pour toute action. L'opérateur est le
 * rôle terrain historique : il agit comme un hôte (même règle que
 * `lib/server/session.ts`).
 */
export function utilisateurDepuisSession(
  session: SessionAuth | null | undefined,
): UtilisateurAuthentifie | null {
  if (!session || session.user.actif === false) return null;
  const tenantId = session.user.tenantId?.trim();
  if (!tenantId) return null;
  const roleBrut = session.user.role?.trim() || "operateur";
  const role = roleBrut === "operateur" ? "hote" : roleBrut;
  return {
    id: session.user.id,
    email: session.user.email,
    nom: session.user.name,
    tenantId,
    roles: [role],
  };
}

export function creerAuthProvider(
  options: OptionsAuthProvider = {},
): AuthProvider {
  const sessionCourante = options.sessionCourante ?? sessionDeLaRequete;

  return {
    async utilisateurCourant(): Promise<UtilisateurAuthentifie | null> {
      return utilisateurDepuisSession(await sessionCourante());
    },
    async exigerUtilisateur(): Promise<UtilisateurAuthentifie> {
      const utilisateur = utilisateurDepuisSession(await sessionCourante());
      if (!utilisateur) {
        throw new ErreurMetier(
          "NON_AUTORISE",
          "Session absente ou compte désactivé : authentification requise.",
        );
      }
      return utilisateur;
    },
  };
}
