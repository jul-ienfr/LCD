import { and, asc, eq, inArray } from "drizzle-orm";
import { ErreurMetier } from "@/domain/erreurs";
import type {
  ProfilPrestataire,
  SpecialitePrestataire,
  ZonePrestataire,
} from "@/domain/prestataire";
import { normaliserSpecialites } from "@/domain/prestataire";
import type {
  EnregistrerProfilPrestataireData,
  PrestataireRepository,
} from "@/application/ports/prestataire-repository";
import { withTenant, type Db } from "../client";
import { prestataireZones, users, zonesOperationnelles } from "../schema";

interface LignePrestataire {
  id: string;
  tenantId: string;
  name: string;
  email: string;
  telephone: string | null;
  specialites: string[] | null;
  tarifHoraireCentimes: number | null;
  rcExpireLe: string | null;
  actif: boolean;
}

async function zonesParPrestataire(
  tx: Db,
  tenantId: string,
  ids: string[],
): Promise<Map<string, ZonePrestataire[]>> {
  const parPrestataire = new Map<string, ZonePrestataire[]>();
  if (ids.length === 0) return parPrestataire;
  const rows = await tx
    .select({
      prestataireId: prestataireZones.prestataireId,
      id: zonesOperationnelles.id,
      nom: zonesOperationnelles.nom,
    })
    .from(prestataireZones)
    .innerJoin(
      zonesOperationnelles,
      and(
        eq(zonesOperationnelles.id, prestataireZones.zoneId),
        eq(zonesOperationnelles.tenantId, tenantId),
      ),
    )
    .where(
      and(
        eq(prestataireZones.tenantId, tenantId),
        inArray(prestataireZones.prestataireId, ids),
      ),
    )
    .orderBy(asc(zonesOperationnelles.nom));
  for (const row of rows) {
    const zones = parPrestataire.get(row.prestataireId) ?? [];
    zones.push({ id: row.id, nom: row.nom });
    parPrestataire.set(row.prestataireId, zones);
  }
  return parPrestataire;
}

function versDomaine(
  row: LignePrestataire,
  zones: ZonePrestataire[],
): ProfilPrestataire {
  return {
    userId: row.id,
    tenantId: row.tenantId,
    nom: row.name,
    email: row.email,
    telephone: row.telephone,
    specialites: normaliserSpecialites(row.specialites ?? []),
    tarifHoraireCentimes: row.tarifHoraireCentimes,
    zones,
    rcExpireLe: row.rcExpireLe,
    actif: row.actif,
  };
}

const COLONNES = {
  id: users.id,
  tenantId: users.tenantId,
  name: users.name,
  email: users.email,
  telephone: users.telephone,
  specialites: users.specialites,
  tarifHoraireCentimes: users.tarifHoraireCentimes,
  rcExpireLe: users.rcExpireLe,
  actif: users.actif,
} as const;

export class DrizzlePrestataireRepository implements PrestataireRepository {
  async lister(tenantId: string): Promise<ProfilPrestataire[]> {
    return withTenant(tenantId, async (tx) => {
      const rows = await tx
        .select(COLONNES)
        .from(users)
        .where(
          and(
            eq(users.tenantId, tenantId),
            eq(users.role, "presta"),
            eq(users.actif, true),
          ),
        )
        .orderBy(asc(users.name));
      const zones = await zonesParPrestataire(
        tx,
        tenantId,
        rows.map((row) => row.id),
      );
      return rows.map((row) => versDomaine(row, zones.get(row.id) ?? []));
    });
  }

  async trouver(
    tenantId: string,
    userId: string,
  ): Promise<ProfilPrestataire | null> {
    return withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .select(COLONNES)
        .from(users)
        .where(
          and(
            eq(users.tenantId, tenantId),
            eq(users.id, userId),
            eq(users.role, "presta"),
            eq(users.actif, true),
          ),
        )
        .limit(1);
      if (!row) return null;
      const zones = await zonesParPrestataire(tx, tenantId, [row.id]);
      return versDomaine(row, zones.get(row.id) ?? []);
    });
  }

  async enregistrer(
    data: EnregistrerProfilPrestataireData,
  ): Promise<ProfilPrestataire> {
    return withTenant(data.tenantId, async (tx) => {
      const [cible] = await tx
        .select({ id: users.id, role: users.role, actif: users.actif })
        .from(users)
        .where(
          and(
            eq(users.tenantId, data.tenantId),
            eq(users.id, data.userId),
          ),
        )
        .limit(1);
      if (!cible || cible.role !== "presta" || !cible.actif) {
        throw new ErreurMetier(
          "PRESTATAIRE_INVALIDE",
          "Prestataire introuvable ou inactif.",
        );
      }

      const zoneIds = [...new Set(data.zoneIds)].filter(Boolean);
      if (zoneIds.length > 0) {
        const valides = await tx
          .select({ id: zonesOperationnelles.id })
          .from(zonesOperationnelles)
          .where(
            and(
              eq(zonesOperationnelles.tenantId, data.tenantId),
              inArray(zonesOperationnelles.id, zoneIds),
            ),
          );
        if (valides.length !== zoneIds.length) {
          throw new ErreurMetier(
            "PRESTATAIRE_INVALIDE",
            "Une zone sélectionnée n'appartient pas à ce tenant.",
          );
        }
      }

      await tx
        .update(users)
        .set({
          telephone: data.telephone,
          specialites: data.specialites as SpecialitePrestataire[],
          tarifHoraireCentimes: data.tarifHoraireCentimes,
          updatedAt: new Date(),
        })
        .where(
          and(eq(users.tenantId, data.tenantId), eq(users.id, data.userId)),
        );

      await tx
        .delete(prestataireZones)
        .where(
          and(
            eq(prestataireZones.tenantId, data.tenantId),
            eq(prestataireZones.prestataireId, data.userId),
          ),
        );
      if (zoneIds.length > 0) {
        await tx.insert(prestataireZones).values(
          zoneIds.map((zoneId) => ({
            tenantId: data.tenantId,
            prestataireId: data.userId,
            zoneId,
          })),
        );
      }

      const [row] = await tx
        .select(COLONNES)
        .from(users)
        .where(
          and(eq(users.tenantId, data.tenantId), eq(users.id, data.userId)),
        )
        .limit(1);
      if (!row) {
        throw new ErreurMetier(
          "PRESTATAIRE_INVALIDE",
          "Prestataire introuvable après enregistrement.",
        );
      }
      const zones = await zonesParPrestataire(tx, data.tenantId, [row.id]);
      return versDomaine(row, zones.get(row.id) ?? []);
    });
  }
}
