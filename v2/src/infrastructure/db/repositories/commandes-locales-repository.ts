/**
 * Dépôt Drizzle de la file de commandes de l'agent local.
 *
 * Deux accès volontairement distincts :
 *  - la résolution du site par empreinte de jeton passe par une fonction SQL
 *    `SECURITY DEFINER` (0128), avant que le tenant ne soit connu ;
 *  - tout le reste passe par `withTenant()`, donc sous RLS.
 *
 * La réclamation utilise `FOR UPDATE SKIP LOCKED` et un bail : deux agents du
 * même site ne traitent jamais la même commande, et un agent mort est remplacé
 * à l'expiration de son bail.
 */
import { and, desc, eq, sql } from "drizzle-orm";
import type {
  CommandesLocalesRepository,
  CreerCommandeLocaleData,
  ResultatCreationCommande,
} from "@/application/ports/commandes-locales";
import {
  BAIL_COMMANDE_MS,
  VALIDITE_COMMANDE_MS,
  type CommandeLocale,
  type StatutCommandeLocale,
  type TransportAgent,
  type TypeCommandeLocale,
} from "@/domain/agent-local";
import type { Site } from "@/domain/portes/porte";
import { withTenant, db } from "../client";
import { commandesLocales, lcdSites } from "../schema";

function iso(valeur: Date | string | null | undefined): string | null {
  if (valeur === null || valeur === undefined) return null;
  return valeur instanceof Date ? valeur.toISOString() : new Date(valeur).toISOString();
}

function objetJson(valeur: unknown): Record<string, unknown> | null {
  return typeof valeur === "object" && valeur !== null && !Array.isArray(valeur)
    ? (valeur as Record<string, unknown>)
    : null;
}

function versCommande(row: typeof commandesLocales.$inferSelect): CommandeLocale {
  return {
    id: row.id,
    tenantId: row.tenantId,
    siteId: row.siteId,
    logementId: row.logementId,
    type: row.type as TypeCommandeLocale,
    ref: row.ref,
    payload: objetJson(row.payload) ?? {},
    statut: row.statut as StatutCommandeLocale,
    prisPar: row.prisPar,
    verrouilleJusqua: iso(row.verrouilleJusqua),
    resultat: objetJson(row.resultat),
    erreur: row.erreur,
    tentatives: row.tentatives,
    expireLe: iso(row.expireLe) ?? new Date().toISOString(),
    appliqueLe: iso(row.appliqueLe),
    creeLe: iso(row.createdAt) ?? new Date().toISOString(),
    majLe: iso(row.updatedAt) ?? new Date().toISOString(),
    termineLe: iso(row.termineLe),
  };
}

type LigneCommande = {
  id: string;
  tenant_id: string;
  site_id: string;
  logement_id: string | null;
  type: string;
  ref: string;
  payload: Record<string, unknown> | null;
  statut: string;
  pris_par: string | null;
  verrouille_jusqua: Date | string | null;
  resultat: Record<string, unknown> | null;
  erreur: string | null;
  tentatives: number;
  expire_le: Date | string;
  applique_le: Date | string | null;
  created_at: Date | string;
  updated_at: Date | string;
  termine_le: Date | string | null;
}

function versCommandeBrute(row: LigneCommande): CommandeLocale {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    siteId: row.site_id,
    logementId: row.logement_id,
    type: row.type as TypeCommandeLocale,
    ref: row.ref,
    payload: objetJson(row.payload) ?? {},
    statut: row.statut as StatutCommandeLocale,
    prisPar: row.pris_par,
    verrouilleJusqua: iso(row.verrouille_jusqua),
    resultat: objetJson(row.resultat),
    erreur: row.erreur,
    tentatives: row.tentatives,
    expireLe: iso(row.expire_le) ?? new Date().toISOString(),
    appliqueLe: iso(row.applique_le),
    creeLe: iso(row.created_at) ?? new Date().toISOString(),
    majLe: iso(row.updated_at) ?? new Date().toISOString(),
    termineLe: iso(row.termine_le),
  };
}

type LigneSiteAgent = {
  id: string;
  tenant_id: string;
  code: string;
  nom: string;
  box_id: string;
  base_url: string;
  runtime: string;
  actif: boolean;
  agent_transport: string;
  agent_token_prefixe: string | null;
  agent_dernier_contact_le: Date | string | null;
  agent_version: string | null;
}

export class DrizzleCommandesLocalesRepository
  implements CommandesLocalesRepository
{
  async creer(
    data: CreerCommandeLocaleData,
  ): Promise<ResultatCreationCommande> {
    return withTenant(data.tenantId, async (tx) => {
      const [inseree] = await tx
        .insert(commandesLocales)
        .values({
          tenantId: data.tenantId,
          siteId: data.siteId,
          logementId: data.logementId ?? null,
          type: data.type,
          ref: data.ref,
          payload: data.payload,
          expireLe: new Date(
            Date.now() + (data.validiteMs ?? VALIDITE_COMMANDE_MS),
          ),
        })
        .onConflictDoNothing({
          target: [commandesLocales.siteId, commandesLocales.ref],
        })
        .returning();
      if (inseree) return { commande: versCommande(inseree), creee: true };

      const [existante] = await tx
        .select()
        .from(commandesLocales)
        .where(
          and(
            eq(commandesLocales.tenantId, data.tenantId),
            eq(commandesLocales.siteId, data.siteId),
            eq(commandesLocales.ref, data.ref),
          ),
        )
        .limit(1);
      if (!existante) {
        throw new Error("Commande locale : conflit de référence introuvable.");
      }
      return { commande: versCommande(existante), creee: false };
    });
  }

  async prendre(
    tenantId: string,
    siteId: string,
    agent: string,
    limite: number,
  ): Promise<CommandeLocale[]> {
    const lot = Math.max(1, Math.min(Math.trunc(limite), 20));
    return withTenant(tenantId, async (tx) => {
      // Une commande jamais réclamée dans l'heure est périmée : on ne rejoue
      // pas une rotation de clé décidée pour un séjour déjà commencé.
      await tx.execute(sql`
        update commandes_locales
        set statut = 'expiree', termine_le = now(), updated_at = now()
        where site_id = ${siteId}
          and statut = 'en_attente'
          and expire_le <= now()
      `);

      // Les commandes HA sont nombreuses (lectures d'affichage) et n'ont pas
      // vocation à s'accumuler : on purge les terminales au-delà de 30 jours.
      // Le Wi-Fi reste conservé pour l'historique et l'audit.
      await tx.execute(sql`
        delete from commandes_locales
        where site_id = ${siteId}
          and type in ('ha_lire', 'ha_commander')
          and statut in ('reussie', 'echec', 'expiree')
          and termine_le < now() - interval '30 days'
      `);

      const lignes = (await tx.execute<LigneCommande>(sql`
        with reclamables as (
          select id
          from commandes_locales
          where site_id = ${siteId}
            and (
              (statut = 'en_attente' and expire_le > now())
              or (statut = 'en_cours' and verrouille_jusqua < now())
            )
          order by created_at
          limit ${lot}
          for update skip locked
        )
        update commandes_locales as c
        set statut = 'en_cours',
            pris_par = ${agent},
            verrouille_jusqua = now() + make_interval(secs => ${BAIL_COMMANDE_MS / 1000}),
            tentatives = c.tentatives + 1,
            updated_at = now()
        from reclamables r
        where c.id = r.id
        returning c.*
      `)) as unknown as LigneCommande[];
      return [...lignes].map(versCommandeBrute);
    });
  }

  async trouver(
    tenantId: string,
    siteId: string,
    ref: string,
  ): Promise<CommandeLocale | null> {
    return withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .select()
        .from(commandesLocales)
        .where(
          and(
            eq(commandesLocales.tenantId, tenantId),
            eq(commandesLocales.siteId, siteId),
            eq(commandesLocales.ref, ref),
          ),
        )
        .limit(1);
      return row ? versCommande(row) : null;
    });
  }

  async listerPourLogement(
    tenantId: string,
    logementId: string,
    limite: number,
  ): Promise<CommandeLocale[]> {
    const lot = Math.max(1, Math.min(Math.trunc(limite), 20));
    return withTenant(tenantId, async (tx) => {
      const rows = await tx
        .select()
        .from(commandesLocales)
        .where(
          and(
            eq(commandesLocales.tenantId, tenantId),
            eq(commandesLocales.logementId, logementId),
          ),
        )
        .orderBy(desc(commandesLocales.createdAt))
        .limit(lot);
      return rows.map(versCommande);
    });
  }

  async terminer(
    tenantId: string,
    siteId: string,
    ref: string,
    agent: string,
    data: {
      statut: Extract<StatutCommandeLocale, "reussie" | "echec">;
      resultat: Record<string, unknown> | null;
      erreur: string | null;
    },
  ): Promise<CommandeLocale | null> {
    return withTenant(tenantId, async (tx) => {
      const [existante] = await tx
        .select()
        .from(commandesLocales)
        .where(
          and(
            eq(commandesLocales.tenantId, tenantId),
            eq(commandesLocales.siteId, siteId),
            eq(commandesLocales.ref, ref),
          ),
        )
        .for("update");
      if (!existante) return null;

      // Rejeu du même agent après une réponse perdue : la commande terminale
      // est rendue telle quelle, jamais rouverte.
      if (
        existante.statut === "reussie" ||
        existante.statut === "echec" ||
        existante.statut === "expiree"
      ) {
        return versCommande(existante);
      }
      // Un bail expiré peut avoir été repris par un autre agent : le retardataire
      // n'écrase pas le résultat du nouveau détenteur.
      if (existante.statut !== "en_cours" || existante.prisPar !== agent) {
        return null;
      }

      const [maj] = await tx
        .update(commandesLocales)
        .set({
          statut: data.statut,
          resultat: data.resultat,
          erreur: data.erreur,
          verrouilleJusqua: null,
          termineLe: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(commandesLocales.id, existante.id))
        .returning();
      return maj ? versCommande(maj) : null;
    });
  }

  async marquerAppliquee(
    tenantId: string,
    commandeId: string,
  ): Promise<void> {
    await withTenant(tenantId, async (tx) => {
      await tx
        .update(commandesLocales)
        .set({ appliqueLe: new Date(), updatedAt: new Date() })
        .where(
          and(
            eq(commandesLocales.tenantId, tenantId),
            eq(commandesLocales.id, commandeId),
          ),
        );
    });
  }

  async expirer(
    tenantId: string,
    siteId: string,
    ref: string,
  ): Promise<boolean> {
    return withTenant(tenantId, async (tx) => {
      const lignes = await tx
        .update(commandesLocales)
        .set({
          statut: "expiree",
          verrouilleJusqua: null,
          termineLe: new Date(),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(commandesLocales.tenantId, tenantId),
            eq(commandesLocales.siteId, siteId),
            eq(commandesLocales.ref, ref),
            eq(commandesLocales.statut, "en_attente"),
          ),
        )
        .returning({ id: commandesLocales.id });
      return lignes.length > 0;
    });
  }

  async trouverSiteParJetonHash(hash: string): Promise<Site | null> {
    const lignes = (await db.execute<LigneSiteAgent>(sql`
      select * from public.lcd_site_par_jeton_agent(${hash})
    `)) as unknown as LigneSiteAgent[];
    const row = [...lignes][0];
    if (!row) return null;
    return {
      id: row.id,
      tenantId: row.tenant_id,
      code: row.code,
      nom: row.nom,
      boxId: row.box_id,
      baseUrl: row.base_url,
      runtime: row.runtime === "moli" ? "moli" : "ha",
      actif: row.actif,
      agentTokenHash: hash,
      agentTokenPrefixe: row.agent_token_prefixe,
      agentTransport: row.agent_transport === "wireguard" ? "wireguard" : "https",
      agentDernierContactLe: iso(row.agent_dernier_contact_le),
      agentVersion: row.agent_version,
    };
  }

  async marquerContactSite(
    tenantId: string,
    siteId: string,
    version: string | null,
  ): Promise<void> {
    await withTenant(tenantId, async (tx) => {
      await tx
        .update(lcdSites)
        .set({
          agentDernierContactLe: new Date(),
          agentVersion: version?.slice(0, 80) || null,
          updatedAt: new Date(),
        })
        .where(and(eq(lcdSites.tenantId, tenantId), eq(lcdSites.id, siteId)));
    });
  }

  async definirJetonAgent(
    tenantId: string,
    siteId: string,
    data: { hash: string | null; prefixe: string | null },
  ): Promise<void> {
    await withTenant(tenantId, async (tx) => {
      await tx
        .update(lcdSites)
        .set({
          agentTokenHash: data.hash,
          agentTokenPrefixe: data.prefixe,
          agentDernierContactLe: null,
          agentVersion: null,
          updatedAt: new Date(),
        })
        .where(and(eq(lcdSites.tenantId, tenantId), eq(lcdSites.id, siteId)));
    });
  }

  async definirTransportAgent(
    tenantId: string,
    siteId: string,
    transport: TransportAgent,
  ): Promise<void> {
    await withTenant(tenantId, async (tx) => {
      await tx
        .update(lcdSites)
        .set({ agentTransport: transport, updatedAt: new Date() })
        .where(and(eq(lcdSites.tenantId, tenantId), eq(lcdSites.id, siteId)));
    });
  }
}
