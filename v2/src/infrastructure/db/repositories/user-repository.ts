import { and, asc, count, eq, ilike, inArray, lt, or, type SQL } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import type { RoleUtilisateur } from "@/domain/utilisateur";
import type {
  CreerUtilisateurData,
  FiltreUtilisateurs,
  UserRepository,
  UtilisateurTenant,
} from "@/application/ports/user-repository";
import { withTenant, db } from "../client";
import { account, session, twoFactor } from "../auth-schema";
import { users } from "../schema";

/**
 * Filtre de recherche des listes de comptes (FR-026) : `ilike` sur le nom et
 * l'e-mail, jamais un filtrage en memoire. Une recherche vide ne filtre rien.
 */
function motifRecherche(recherche: string | undefined): SQL | undefined {
  const terme = (recherche ?? "").trim();
  if (!terme) return undefined;
  // `%` et `_` sont des jokers SQL : echappes pour rester une recherche litterale.
  const motif = `%${terme.replace(/[\\%_]/gu, (caractere) => `\\${caractere}`)}%`;
  return or(ilike(users.name, motif), ilike(users.email, motif));
}

function versDomaine(row: typeof users.$inferSelect): UtilisateurTenant {
  return {
    id: row.id,
    tenantId: row.tenantId,
    email: row.email,
    name: row.name,
    role: row.role,
    actif: row.actif,
    rcExpireLe: row.rcExpireLe,
  };
}

export class DrizzleUserRepository implements UserRepository {
  async listerParRole(
    tenantId: string,
    role: string,
  ): Promise<UtilisateurTenant[]> {
    return withTenant(tenantId, async (tx) => {
      const rows = await tx
        .select()
        .from(users)
        .where(
          and(
            eq(users.tenantId, tenantId),
            eq(users.role, role),
            eq(users.actif, true),
          ),
        )
        .orderBy(asc(users.name));
      return rows.map(versDomaine);
    });
  }

  /**
   * FR-026 : liste bornee cote SQL. La recherche porte sur le nom et l'e-mail ;
   * l'etat 2FA n'est lu que pour les lignes de la page.
   */
  async listerPage(
    tenantId: string,
    filtre: FiltreUtilisateurs,
  ): Promise<UtilisateurTenant[]> {
    return withTenant(tenantId, async (tx) => {
      const rows = await tx
        .select()
        .from(users)
        .where(and(eq(users.tenantId, tenantId), motifRecherche(filtre.recherche)))
        // Ordre identique au calcul de rang : nom, puis e-mail pour departager
        // deux homonymes — sinon la page affichee et le rang divergent.
        .orderBy(asc(users.name), asc(users.email))
        .limit(filtre.limite)
        .offset(filtre.decalage);
      const ids = rows.map((row) => row.id);
      const facteurs =
        ids.length === 0
          ? []
          : await tx
              .select({ userId: twoFactor.userId })
              .from(twoFactor)
              .where(inArray(twoFactor.userId, ids));
      const actifs = new Set(facteurs.map((facteur) => facteur.userId));
      return rows.map((row) => ({
        ...versDomaine(row),
        deuxFacteurs: actifs.has(row.id),
      }));
    });
  }

  async compter(
    tenantId: string,
    filtre: { recherche?: string; actif?: boolean; role?: string } = {},
  ): Promise<number> {
    return withTenant(tenantId, async (tx) => {
      const [ligne] = await tx
        .select({ total: count() })
        .from(users)
        .where(
          and(
            eq(users.tenantId, tenantId),
            motifRecherche(filtre.recherche),
            filtre.actif === undefined ? undefined : eq(users.actif, filtre.actif),
            filtre.role === undefined ? undefined : eq(users.role, filtre.role),
          ),
        );
      return Number(ligne?.total ?? 0);
    });
  }

  /**
   * Rang du compte dans l'ordre (nom, e-mail). Compte en SQL les comptes qui
   * le precedent : jamais la liste entiere en memoire.
   */
  async rangDuCompte(
    tenantId: string,
    id: string,
    recherche?: string,
  ): Promise<number | null> {
    return withTenant(tenantId, async (tx) => {
      const [cible] = await tx
        .select({ name: users.name, email: users.email })
        .from(users)
        .where(and(eq(users.tenantId, tenantId), eq(users.id, id)))
        .limit(1);
      if (!cible) return null;
      const [ligne] = await tx
        .select({ avant: count() })
        .from(users)
        .where(
          and(
            eq(users.tenantId, tenantId),
            motifRecherche(recherche),
            or(
              lt(users.name, cible.name),
              and(eq(users.name, cible.name), lt(users.email, cible.email)),
            ),
          ),
        );
      return Number(ligne?.avant ?? 0);
    });
  }

  async listerParTenant(tenantId: string): Promise<UtilisateurTenant[]> {
    return withTenant(tenantId, async (tx) => {
      const rows = await tx
        .select()
        .from(users)
        .where(eq(users.tenantId, tenantId))
        .orderBy(asc(users.name));
      const ids = rows.map((row) => row.id);
      const facteurs =
        ids.length === 0
          ? []
          : await tx
              .select({ userId: twoFactor.userId })
              .from(twoFactor)
              .where(inArray(twoFactor.userId, ids));
      const actifs = new Set(facteurs.map((facteur) => facteur.userId));
      return rows.map((row) => ({
        ...versDomaine(row),
        deuxFacteurs: actifs.has(row.id),
      }));
    });
  }

  async trouverParId(
    tenantId: string,
    id: string,
  ): Promise<UtilisateurTenant | null> {
    return withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .select()
        .from(users)
        .where(and(eq(users.tenantId, tenantId), eq(users.id, id)))
        .limit(1);
      return row ? versDomaine(row) : null;
    });
  }

  async trouverParEmail(email: string): Promise<UtilisateurTenant | null> {
    // `users` n'est pas sous RLS : l'email est unique au niveau plateforme.
    const [row] = await db
      .select()
      .from(users)
      .where(eq(users.email, email.trim().toLowerCase()))
      .limit(1);
    return row ? versDomaine(row) : null;
  }

  async creer(data: CreerUtilisateurData): Promise<UtilisateurTenant> {
    return withTenant(data.tenantId, async (tx) => {
      const id = randomUUID();
      const [user] = await tx
        .insert(users)
        .values({
          id,
          tenantId: data.tenantId,
          name: data.name,
          email: data.email.toLowerCase(),
          emailVerified: true,
          role: data.role,
          actif: true,
        })
        .returning();
      if (!user) throw new Error("Utilisateur : aucune ligne retournée.");

      const hash = await hashPassword(data.password);
      await tx.insert(account).values({
        id: randomUUID(),
        accountId: id,
        providerId: "credential",
        userId: id,
        password: hash,
      });

      return versDomaine(user);
    });
  }

  async changerActif(
    tenantId: string,
    id: string,
    actif: boolean,
  ): Promise<UtilisateurTenant | null> {
    await withTenant(tenantId, async (tx) => {
      await tx
        .update(users)
        .set({ actif, updatedAt: new Date() })
        .where(and(eq(users.tenantId, tenantId), eq(users.id, id)));
      if (!actif) {
        // Déconnexion immédiate de toutes les sessions ouvertes.
        await tx.delete(session).where(eq(session.userId, id));
      }
    });
    return this.trouverParId(tenantId, id);
  }

  async changerRole(
    tenantId: string,
    id: string,
    role: RoleUtilisateur,
  ): Promise<UtilisateurTenant | null> {
    await withTenant(tenantId, async (tx) => {
      await tx
        .update(users)
        .set({ role, updatedAt: new Date() })
        .where(and(eq(users.tenantId, tenantId), eq(users.id, id)));
    });
    return this.trouverParId(tenantId, id);
  }

  async reinitialiserMotDePasse(
    tenantId: string,
    id: string,
    password: string,
  ): Promise<boolean> {
    return withTenant(tenantId, async (tx) => {
      const [existant] = await tx
        .select({ id: account.id })
        .from(account)
        .where(
          and(eq(account.userId, id), eq(account.providerId, "credential")),
        )
        .limit(1);
      const hash = await hashPassword(password);

      if (existant) {
        await tx
          .update(account)
          .set({ password: hash, updatedAt: new Date() })
          .where(eq(account.id, existant.id));
      } else {
        await tx.insert(account).values({
          id: randomUUID(),
          accountId: id,
          providerId: "credential",
          userId: id,
          password: hash,
        });
      }
      // Un mot de passe réinitialisé invalide les sessions existantes.
      await tx.delete(session).where(eq(session.userId, id));
      return true;
    });
  }

  async compterActifsParRole(
    tenantId: string,
    role: string,
  ): Promise<number> {
    return withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .select({ nombre: count() })
        .from(users)
        .where(
          and(
            eq(users.tenantId, tenantId),
            eq(users.role, role),
            eq(users.actif, true),
          ),
        );
      return Number(row?.nombre ?? 0);
    });
  }

  async aDeuxFacteurs(tenantId: string, id: string): Promise<boolean> {
    return withTenant(tenantId, async (tx) => {
      const [utilisateur] = await tx
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.tenantId, tenantId), eq(users.id, id)))
        .limit(1);
      if (!utilisateur) return false;
      const [facteur] = await tx
        .select({ id: twoFactor.id })
        .from(twoFactor)
        .where(eq(twoFactor.userId, id))
        .limit(1);
      return Boolean(facteur);
    });
  }

  async supprimerDeuxFacteurs(
    tenantId: string,
    id: string,
  ): Promise<boolean> {    return withTenant(tenantId, async (tx) => {
      const [utilisateur] = await tx
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.tenantId, tenantId), eq(users.id, id)))
        .limit(1);
      if (!utilisateur) return false;

      const supprimes = await tx
        .delete(twoFactor)
        .where(eq(twoFactor.userId, id))
        .returning({ id: twoFactor.id });
      if (supprimes.length === 0) return false;

      // Une 2FA retirée par un admin invalide aussi les sessions ouvertes.
      await tx.delete(session).where(eq(session.userId, id));
      return true;
    });
  }

  async definirRcExpireLe(
    tenantId: string,
    id: string,
    rcExpireLe: string | null,
  ): Promise<UtilisateurTenant | null> {
    await withTenant(tenantId, async (tx) => {
      await tx
        .update(users)
        .set({ rcExpireLe, updatedAt: new Date() })
        .where(and(eq(users.tenantId, tenantId), eq(users.id, id)));
    });
    return this.trouverParId(tenantId, id);
  }
}
