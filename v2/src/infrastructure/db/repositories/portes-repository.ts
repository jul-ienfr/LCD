/**
 * Dépôt Drizzle des sites, intercoms, portes et autorisations — spec 007.
 *
 * Toutes les lectures passent par `withTenant()` : la politique RLS filtre par
 * `app.tenant_id`, et la résolution (logement, porte) joint `portes_logements`
 * dans la même requête. Un `box_id` d'un autre tenant reste donc
 * inatteignable même s'il est deviné.
 */

import { and, asc, eq, inArray } from "drizzle-orm";
import type {
  CreerIntercomData,
  CreerPorteData,
  CreerSiteData,
  PorteInventaire,
  PortesRepository,
  ResultatCreation,
} from "@/application/ports/portes-repository";
import type {
  Intercom,
  KindIntercom,
  Porte,
  PorteResolue,
  ProfilGarde,
  Site,
  TypePorte,
} from "@/domain/portes/porte";
import { withTenant } from "../client";
import {
  intercoms,
  lcdSites,
  logements,
  portes,
  portesLogements,
} from "../schema";

function versSite(row: typeof lcdSites.$inferSelect): Site {
  return {
    id: row.id,
    tenantId: row.tenantId,
    code: row.code,
    nom: row.nom,
    boxId: row.boxId,
    baseUrl: row.baseUrl,
    runtime: row.runtime === "moli" ? "moli" : "ha",
    actif: row.actif,
    agentTokenHash: row.agentTokenHash ?? null,
    agentTokenPrefixe: row.agentTokenPrefixe ?? null,
    agentTransport: row.agentTransport === "wireguard" ? "wireguard" : "https",
    agentDernierContactLe: row.agentDernierContactLe?.toISOString() ?? null,
    agentVersion: row.agentVersion ?? null,
  };
}

function versIntercom(row: typeof intercoms.$inferSelect): Intercom {
  return {
    id: row.id,
    tenantId: row.tenantId,
    siteId: row.siteId,
    deviceApiId: row.deviceApiId,
    kind: row.kind === "video" ? "video" : "audio",
    libelle: row.libelle,
    actif: row.actif,
  };
}

function versPorte(row: typeof portes.$inferSelect): Porte {
  return {
    id: row.id,
    tenantId: row.tenantId,
    siteId: row.siteId,
    intercomId: row.intercomId,
    code: row.code,
    type: row.type as TypePorte,
    scriptCible: row.scriptCible,
    guardProfile: row.guardProfile as ProfilGarde,
    actif: row.actif,
  };
}

/** `returning()` type `T | undefined` : une insertion sans ligne est une erreur. */
function ligneCreee<T>(row: T | undefined): T {
  if (!row) throw new Error("Insertion sans ligne retournée.");
  return row;
}

/**
 * Détecte une violation d'unicité PostgreSQL (code 23505).
 *
 * postgres.js encapsule l'erreur d'origine dans `cause` : vérifier le seul
 * niveau supérieur laisserait passer un doublon comme une panne.
 */
function estConflitUnique(erreur: unknown, profondeur = 0): boolean {
  if (typeof erreur !== "object" || erreur === null || profondeur > 3) {
    return false;
  }
  if ((erreur as { code?: string }).code === "23505") return true;
  return estConflitUnique((erreur as { cause?: unknown }).cause, profondeur + 1);
}

export class DrizzlePortesRepository implements PortesRepository {
  // --- Sites ---

  async creerSite(data: CreerSiteData): Promise<ResultatCreation<Site>> {
    try {
      return await withTenant(data.tenantId, async (tx) => {
        const [cree] = await tx
          .insert(lcdSites)
          .values({
            tenantId: data.tenantId,
            code: data.code,
            nom: data.nom,
            boxId: data.boxId,
            baseUrl: data.baseUrl,
            runtime: data.runtime ?? "ha",
            jetonRef: data.jetonRef ?? null,
          })
          .returning();
        return { ok: true as const, valeur: versSite(ligneCreee(cree)) };
      });
    } catch (erreur) {
      if (estConflitUnique(erreur)) {
        return { ok: false, erreur: "code_deja_pris" };
      }
      throw erreur;
    }
  }

  async listerSites(tenantId: string): Promise<Site[]> {
    return withTenant(tenantId, async (tx) => {
      const rows = await tx
        .select()
        .from(lcdSites)
        .where(eq(lcdSites.tenantId, tenantId))
        .orderBy(asc(lcdSites.code));
      return rows.map(versSite);
    });
  }

  async trouverSiteParBox(
    tenantId: string,
    boxId: string,
  ): Promise<Site | null> {
    return withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .select()
        .from(lcdSites)
        .where(and(eq(lcdSites.tenantId, tenantId), eq(lcdSites.boxId, boxId)))
        .limit(1);
      return row ? versSite(row) : null;
    });
  }

  async trouverSiteParCode(
    tenantId: string,
    code: string,
  ): Promise<Site | null> {
    return withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .select()
        .from(lcdSites)
        .where(and(eq(lcdSites.tenantId, tenantId), eq(lcdSites.code, code)))
        .limit(1);
      return row ? versSite(row) : null;
    });
  }

  // --- Intercoms ---

  async creerIntercom(
    data: CreerIntercomData,
  ): Promise<ResultatCreation<Intercom>> {
    try {
      return await withTenant(data.tenantId, async (tx) => {
        const [cree] = await tx
          .insert(intercoms)
          .values({
            tenantId: data.tenantId,
            siteId: data.siteId,
            deviceApiId: data.deviceApiId,
            kind: data.kind,
            libelle: data.libelle,
            compteRingRef: data.compteRingRef ?? null,
          })
          .returning();
        return { ok: true as const, valeur: versIntercom(ligneCreee(cree)) };
      });
    } catch (erreur) {
      if (estConflitUnique(erreur)) {
        return { ok: false, erreur: "device_deja_pris" };
      }
      throw erreur;
    }
  }

  async listerIntercoms(
    tenantId: string,
    siteId: string,
  ): Promise<Intercom[]> {
    return withTenant(tenantId, async (tx) => {
      const rows = await tx
        .select()
        .from(intercoms)
        .where(
          and(eq(intercoms.tenantId, tenantId), eq(intercoms.siteId, siteId)),
        )
        .orderBy(asc(intercoms.libelle));
      return rows.map(versIntercom);
    });
  }

  // --- Portes ---

  async creerPorte(data: CreerPorteData): Promise<ResultatCreation<Porte>> {
    try {
      return await withTenant(data.tenantId, async (tx) => {
        // Le site doit appartenir au tenant : la FK ne le garantit pas seule.
        const [site] = await tx
          .select({ id: lcdSites.id })
          .from(lcdSites)
          .where(
            and(
              eq(lcdSites.id, data.siteId),
              eq(lcdSites.tenantId, data.tenantId),
            ),
          )
          .limit(1);
        if (!site) {
          return { ok: false as const, erreur: "site_inconnu" };
        }

        const [cree] = await tx
          .insert(portes)
          .values({
            tenantId: data.tenantId,
            siteId: data.siteId,
            intercomId: data.intercomId ?? null,
            code: data.code,
            type: data.type,
            scriptCible: data.scriptCible,
            guardProfile: data.guardProfile ?? "standard",
          })
          .returning();
        return { ok: true as const, valeur: versPorte(ligneCreee(cree)) };
      });
    } catch (erreur) {
      if (estConflitUnique(erreur)) {
        return { ok: false, erreur: "code_deja_pris" };
      }
      throw erreur;
    }
  }

  async listerPortes(tenantId: string): Promise<Porte[]> {
    return withTenant(tenantId, async (tx) => {
      const rows = await tx
        .select()
        .from(portes)
        .where(eq(portes.tenantId, tenantId))
        .orderBy(asc(portes.code));
      return rows.map(versPorte);
    });
  }

  /** La requête de `data-model.md` §4 : une seule, sous RLS. */
  async resoudre(
    tenantId: string,
    logementId: string,
    porteId: string,
  ): Promise<PorteResolue | null> {
    return withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .select({
          porte: portes,
          site: lcdSites,
          deviceApiId: intercoms.deviceApiId,
        })
        .from(portes)
        .innerJoin(lcdSites, eq(lcdSites.id, portes.siteId))
        .leftJoin(intercoms, eq(intercoms.id, portes.intercomId))
        .innerJoin(portesLogements, eq(portesLogements.porteId, portes.id))
        .innerJoin(logements, eq(logements.id, portesLogements.logementId))
        .where(
          and(
            eq(portes.id, porteId),
            eq(portes.tenantId, tenantId),
            eq(logements.tenantId, tenantId),
            eq(portesLogements.logementId, logementId),
            eq(portes.actif, true),
          ),
        )
        .limit(1);

      if (!row) return null;
      return {
        porte: versPorte(row.porte),
        site: versSite(row.site),
        deviceApiId: row.deviceApiId ?? null,
      };
    });
  }

  async listerPourLogement(
    tenantId: string,
    logementId: string,
  ): Promise<Array<{ porte: Porte; site: Site; deviceApiId: number | null }>> {
    return withTenant(tenantId, async (tx) => {
      const rows = await tx
        .select({
          porte: portes,
          site: lcdSites,
          deviceApiId: intercoms.deviceApiId,
        })
        .from(portes)
        .innerJoin(lcdSites, eq(lcdSites.id, portes.siteId))
        .leftJoin(intercoms, eq(intercoms.id, portes.intercomId))
        .innerJoin(portesLogements, eq(portesLogements.porteId, portes.id))
        .where(eq(portesLogements.logementId, logementId))
        .orderBy(asc(portes.code));
      return rows.map((row) => ({
        porte: versPorte(row.porte),
        site: versSite(row.site),
        deviceApiId: row.deviceApiId ?? null,
      }));
    });
  }

  async listerInventaire(tenantId: string): Promise<PorteInventaire[]> {
    return withTenant(tenantId, async (tx) => {
      const portesRows = await tx
        .select({
          porte: portes,
          site: lcdSites,
          deviceApiId: intercoms.deviceApiId,
        })
        .from(portes)
        .innerJoin(lcdSites, eq(lcdSites.id, portes.siteId))
        .leftJoin(intercoms, eq(intercoms.id, portes.intercomId))
        .where(eq(portes.tenantId, tenantId))
        .orderBy(asc(portes.code));

      const associations = await tx
        .select({
          porteId: portesLogements.porteId,
          logementCode: logements.code,
        })
        .from(portesLogements)
        .innerJoin(logements, eq(logements.id, portesLogements.logementId))
        .where(eq(portesLogements.tenantId, tenantId));

      const parPorte = new Map<string, string[]>();
      for (const a of associations) {
        const liste = parPorte.get(a.porteId) ?? [];
        liste.push(a.logementCode);
        parPorte.set(a.porteId, liste);
      }

      return portesRows.map((row) => ({
        porte: versPorte(row.porte),
        site: versSite(row.site),
        deviceApiId: row.deviceApiId ?? null,
        logements: (parPorte.get(row.porte.id) ?? []).sort(),
      }));
    });
  }

  async associer(
    tenantId: string,
    porteId: string,
    logementIds: string[],
  ): Promise<
    | { ok: true; logements: string[] }
    | { ok: false; erreur: "hors_tenant" | "porte_inconnue" }
  > {
    return withTenant(tenantId, async (tx) => {
      const [porte] = await tx
        .select({ id: portes.id })
        .from(portes)
        .where(and(eq(portes.id, porteId), eq(portes.tenantId, tenantId)))
        .limit(1);
      if (!porte) return { ok: false as const, erreur: "porte_inconnue" };

      // Tous les logements doivent appartenir au tenant : sinon rien n'est
      // écrit (contrat PUT /hote/portes/{id}/logements).
      if (logementIds.length > 0) {
        const trouves = await tx
          .select({ id: logements.id })
          .from(logements)
          .where(
            and(
              inArray(logements.id, logementIds),
              eq(logements.tenantId, tenantId),
            ),
          );
        if (trouves.length !== new Set(logementIds).size) {
          return { ok: false as const, erreur: "hors_tenant" };
        }
      }

      await tx
        .delete(portesLogements)
        .where(eq(portesLogements.porteId, porteId));

      if (logementIds.length > 0) {
        await tx.insert(portesLogements).values(
          [...new Set(logementIds)].map((logementId) => ({
            porteId,
            logementId,
            tenantId,
          })),
        );
      }

      const codes = await tx
        .select({ code: logements.code })
        .from(logements)
        .where(inArray(logements.id, [...new Set(logementIds)]));
      return { ok: true as const, logements: codes.map((c) => c.code).sort() };
    });
  }

  async trouverPorte(tenantId: string, porteId: string): Promise<Porte | null> {
    return withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .select()
        .from(portes)
        .where(and(eq(portes.id, porteId), eq(portes.tenantId, tenantId)))
        .limit(1);
      return row ? versPorte(row) : null;
    });
  }

  async trouverSite(tenantId: string, siteId: string): Promise<Site | null> {
    return withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .select()
        .from(lcdSites)
        .where(and(eq(lcdSites.id, siteId), eq(lcdSites.tenantId, tenantId)))
        .limit(1);
      return row ? versSite(row) : null;
    });
  }

  async codeLogement(
    tenantId: string,
    logementId: string,
  ): Promise<string | null> {
    return withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .select({ code: logements.code })
        .from(logements)
        .where(
          and(
            eq(logements.id, logementId),
            eq(logements.tenantId, tenantId),
          ),
        )
        .limit(1);
      return row?.code ?? null;
    });
  }
}

/** Types exportés pour les tests mémoire. */
export type { Intercom, KindIntercom, Porte, Site };
