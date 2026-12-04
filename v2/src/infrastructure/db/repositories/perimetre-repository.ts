import { and, asc, eq, inArray } from "drizzle-orm";
import type {
  AttributionUtilisateur,
  GroupeLogements,
  GroupeLogementsData,
  PerimetreRepository,
} from "@/application/ports/perimetre-repository";
import type {
  AttributionLogement,
  NiveauAccesLogement,
  PorteeLogements,
} from "@/domain/perimetre";
import { withTenant } from "../client";
import {
  groupeLogementsDroits,
  groupeLogementsMembres,
  groupesLogements,
  logementUtilisateurs,
  users,
} from "../schema";

/**
 * Lecture et écriture des faits du périmètre. Aucune décision ici : le niveau
 * effectif se calcule dans `src/domain/perimetre.ts`.
 */

export class DrizzlePerimetreRepository implements PerimetreRepository {
  async porteeUtilisateur(
    tenantId: string,
    userId: string,
  ): Promise<PorteeLogements> {
    return withTenant(tenantId, async (tx) => {
      const [ligne] = await tx
        .select({ portee: users.porteeLogements })
        .from(users)
        .where(and(eq(users.tenantId, tenantId), eq(users.id, userId)))
        .limit(1);
      return ligne?.portee === "restreinte" ? "restreinte" : "tenant";
    });
  }

  async listerPortees(
    tenantId: string,
  ): Promise<{ userId: string; portee: PorteeLogements }[]> {
    return withTenant(tenantId, async (tx) => {
      const rows = await tx
        .select({ userId: users.id, portee: users.porteeLogements })
        .from(users)
        .where(eq(users.tenantId, tenantId));
      return rows.map((row) => ({
        userId: row.userId,
        portee: row.portee === "restreinte" ? "restreinte" : "tenant",
      }));
    });
  }

  async definirPortee(
    tenantId: string,
    userId: string,
    portee: PorteeLogements,
  ): Promise<void> {
    await withTenant(tenantId, async (tx) => {
      await tx
        .update(users)
        .set({ porteeLogements: portee, updatedAt: new Date() })
        .where(and(eq(users.tenantId, tenantId), eq(users.id, userId)));
    });
  }

  async attributionsUtilisateur(
    tenantId: string,
    userId: string,
  ): Promise<AttributionUtilisateur[]> {
    return withTenant(tenantId, async (tx) => {
      const rows = await tx
        .select({
          logementId: logementUtilisateurs.logementId,
          userId: logementUtilisateurs.userId,
          niveau: logementUtilisateurs.niveau,
        })
        .from(logementUtilisateurs)
        .where(
          and(
            eq(logementUtilisateurs.tenantId, tenantId),
            eq(logementUtilisateurs.userId, userId),
          ),
        );
      return rows.map((row) => ({
        logementId: row.logementId,
        userId: row.userId,
        niveau: row.niveau === "lecture" ? "lecture" : "gestion",
      }));
    });
  }

  async listerAttributions(tenantId: string): Promise<AttributionUtilisateur[]> {
    return withTenant(tenantId, async (tx) => {
      const rows = await tx
        .select({
          logementId: logementUtilisateurs.logementId,
          userId: logementUtilisateurs.userId,
          niveau: logementUtilisateurs.niveau,
        })
        .from(logementUtilisateurs)
        .where(eq(logementUtilisateurs.tenantId, tenantId));
      return rows.map((row) => ({
        logementId: row.logementId,
        userId: row.userId,
        niveau: row.niveau === "lecture" ? "lecture" : "gestion",
      }));
    });
  }

  async attribuerLogement(
    tenantId: string,
    userId: string,
    logementId: string,
    niveau: NiveauAccesLogement,
  ): Promise<void> {
    await withTenant(tenantId, async (tx) => {
      await tx
        .insert(logementUtilisateurs)
        .values({ tenantId, userId, logementId, niveau })
        .onConflictDoUpdate({
          target: [
            logementUtilisateurs.tenantId,
            logementUtilisateurs.userId,
            logementUtilisateurs.logementId,
          ],
          set: { niveau },
        });
    });
  }

  async retirerAttribution(
    tenantId: string,
    userId: string,
    logementId: string,
  ): Promise<void> {
    await withTenant(tenantId, async (tx) => {
      await tx
        .delete(logementUtilisateurs)
        .where(
          and(
            eq(logementUtilisateurs.tenantId, tenantId),
            eq(logementUtilisateurs.userId, userId),
            eq(logementUtilisateurs.logementId, logementId),
          ),
        );
    });
  }

  async listerGroupes(tenantId: string): Promise<GroupeLogements[]> {
    return withTenant(tenantId, async (tx) => {
      const groupes = await tx
        .select()
        .from(groupesLogements)
        .where(eq(groupesLogements.tenantId, tenantId))
        .orderBy(asc(groupesLogements.nom));
      if (groupes.length === 0) return [];
      const ids = groupes.map((groupe) => groupe.id);
      const [membres, droits] = await Promise.all([
        tx
          .select({
            groupeId: groupeLogementsMembres.groupeId,
            userId: groupeLogementsMembres.userId,
          })
          .from(groupeLogementsMembres)
          .where(
            and(
              eq(groupeLogementsMembres.tenantId, tenantId),
              inArray(groupeLogementsMembres.groupeId, ids),
            ),
          ),
        tx
          .select({
            groupeId: groupeLogementsDroits.groupeId,
            logementId: groupeLogementsDroits.logementId,
            niveau: groupeLogementsDroits.niveau,
          })
          .from(groupeLogementsDroits)
          .where(
            and(
              eq(groupeLogementsDroits.tenantId, tenantId),
              inArray(groupeLogementsDroits.groupeId, ids),
            ),
          ),
      ]);
      return groupes.map((groupe) => ({
        id: groupe.id,
        nom: groupe.nom,
        description: groupe.description,
        actif: groupe.actif,
        createdAt: groupe.createdAt,
        membres: membres
          .filter((membre) => membre.groupeId === groupe.id)
          .map((membre) => membre.userId),
        logements: droits
          .filter((droit) => droit.groupeId === groupe.id)
          .map((droit) => ({
            logementId: droit.logementId,
            niveau: droit.niveau === "lecture" ? "lecture" : "gestion",
          })),
      }));
    });
  }

  async creerGroupe(
    tenantId: string,
    data: GroupeLogementsData,
  ): Promise<GroupeLogements> {
    return withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .insert(groupesLogements)
        .values({
          tenantId,
          nom: data.nom,
          description: data.description,
          actif: data.actif,
        })
        .returning();
      if (!row) throw new Error("Création du groupe : aucune ligne retournée.");
      return {
        id: row.id,
        nom: row.nom,
        description: row.description,
        actif: row.actif,
        membres: [],
        logements: [],
        createdAt: row.createdAt,
      };
    });
  }

  async modifierGroupe(
    tenantId: string,
    groupeId: string,
    data: GroupeLogementsData,
  ): Promise<GroupeLogements | null> {
    return withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .update(groupesLogements)
        .set({
          nom: data.nom,
          description: data.description,
          actif: data.actif,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(groupesLogements.tenantId, tenantId),
            eq(groupesLogements.id, groupeId),
          ),
        )
        .returning();
      if (!row) return null;
      return {
        id: row.id,
        nom: row.nom,
        description: row.description,
        actif: row.actif,
        membres: [],
        logements: [],
        createdAt: row.createdAt,
      };
    });
  }

  async supprimerGroupe(tenantId: string, groupeId: string): Promise<boolean> {
    return withTenant(tenantId, async (tx) => {
      const rows = await tx
        .delete(groupesLogements)
        .where(
          and(
            eq(groupesLogements.tenantId, tenantId),
            eq(groupesLogements.id, groupeId),
          ),
        )
        .returning({ id: groupesLogements.id });
      return rows.length > 0;
    });
  }

  async ajouterMembre(
    tenantId: string,
    groupeId: string,
    userId: string,
  ): Promise<void> {
    await withTenant(tenantId, async (tx) => {
      await tx
        .insert(groupeLogementsMembres)
        .values({ tenantId, groupeId, userId })
        .onConflictDoNothing();
    });
  }

  async retirerMembre(
    tenantId: string,
    groupeId: string,
    userId: string,
  ): Promise<void> {
    await withTenant(tenantId, async (tx) => {
      await tx
        .delete(groupeLogementsMembres)
        .where(
          and(
            eq(groupeLogementsMembres.tenantId, tenantId),
            eq(groupeLogementsMembres.groupeId, groupeId),
            eq(groupeLogementsMembres.userId, userId),
          ),
        );
    });
  }

  async affecterLogementAuGroupe(
    tenantId: string,
    groupeId: string,
    logementId: string,
    niveau: NiveauAccesLogement,
  ): Promise<void> {
    await withTenant(tenantId, async (tx) => {
      await tx
        .insert(groupeLogementsDroits)
        .values({ tenantId, groupeId, logementId, niveau })
        .onConflictDoUpdate({
          target: [
            groupeLogementsDroits.tenantId,
            groupeLogementsDroits.groupeId,
            groupeLogementsDroits.logementId,
          ],
          set: { niveau },
        });
    });
  }

  async retirerLogementDuGroupe(
    tenantId: string,
    groupeId: string,
    logementId: string,
  ): Promise<void> {
    await withTenant(tenantId, async (tx) => {
      await tx
        .delete(groupeLogementsDroits)
        .where(
          and(
            eq(groupeLogementsDroits.tenantId, tenantId),
            eq(groupeLogementsDroits.groupeId, groupeId),
            eq(groupeLogementsDroits.logementId, logementId),
          ),
        );
    });
  }

  async attributionsEffectives(
    tenantId: string,
    userId: string,
  ): Promise<AttributionLogement[]> {
    return withTenant(tenantId, async (tx) => {
      const directes = await tx
        .select({
          logementId: logementUtilisateurs.logementId,
          niveau: logementUtilisateurs.niveau,
        })
        .from(logementUtilisateurs)
        .where(
          and(
            eq(logementUtilisateurs.tenantId, tenantId),
            eq(logementUtilisateurs.userId, userId),
          ),
        );

      const viaGroupes = await tx
        .select({
          logementId: groupeLogementsDroits.logementId,
          niveau: groupeLogementsDroits.niveau,
          groupeId: groupesLogements.id,
          groupeNom: groupesLogements.nom,
        })
        .from(groupeLogementsMembres)
        .innerJoin(
          groupesLogements,
          and(
            eq(groupesLogements.id, groupeLogementsMembres.groupeId),
            eq(groupesLogements.tenantId, tenantId),
            eq(groupesLogements.actif, true),
          ),
        )
        .innerJoin(
          groupeLogementsDroits,
          and(
            eq(groupeLogementsDroits.groupeId, groupeLogementsMembres.groupeId),
            eq(groupeLogementsDroits.tenantId, tenantId),
          ),
        )
        .where(
          and(
            eq(groupeLogementsMembres.tenantId, tenantId),
            eq(groupeLogementsMembres.userId, userId),
          ),
        );

      return [
        ...directes.map((row) => ({
          logementId: row.logementId,
          niveau: (row.niveau === "lecture" ? "lecture" : "gestion") as NiveauAccesLogement,
          source: "utilisateur" as const,
          groupeId: null,
          groupeNom: null,
        })),
        ...viaGroupes.map((row) => ({
          logementId: row.logementId,
          niveau: (row.niveau === "lecture" ? "lecture" : "gestion") as NiveauAccesLogement,
          source: "groupe" as const,
          groupeId: row.groupeId,
          groupeNom: row.groupeNom,
        })),
      ];
    });
  }
}