import { and, eq } from "drizzle-orm";
import type {
  CreerLogementData,
  EnregistrementLogementData,
  EnregistrementLogementRepository,
  LogementRepository,
  ProlongationLogementRepository,
} from "@/application/ports/logement-repository";
import { ErreurMetier } from "@/domain/erreurs";
import type { Logement } from "@/domain/logement";
import { withTenant } from "../client";
import { logements, zonesOperationnelles } from "../schema";

function versDomaine(row: typeof logements.$inferSelect): Logement {
  return {
    id: row.id,
    tenantId: row.tenantId,
    code: row.code,
    nom: row.nom,
    siteId: row.siteId,
    adresse: row.adresse ?? undefined,
    checkinHeure: row.checkinHeure ?? undefined,
    checkoutHeure: row.checkoutHeure ?? undefined,
    prolongationPolitique:
      (row.prolongationPolitique as Logement["prolongationPolitique"]) ??
      undefined,
    prolongationRemiseBp: row.prolongationRemiseBp,
    checkinInstructions: row.checkinInstructions ?? undefined,
    wifiSsid: row.wifiSsid ?? undefined,
    wifiPassword: row.wifiPassword ?? undefined,
    wifiInviteExternalId: row.wifiInviteExternalId ?? undefined,
    wifiInviteExpireLe: row.wifiInviteExpireLe ?? undefined,
    wifiPrincipalSsid: row.wifiPrincipalSsid ?? undefined,
    wifiPrincipalPassword: row.wifiPrincipalPassword ?? undefined,
    regles: row.regles ?? undefined,
    urgenceTel: row.urgenceTel ?? undefined,
    guideTexte: row.guideTexte ?? undefined,
    guideLangueDefaut: row.guideLangueDefaut ?? undefined,
    guidePartenaireNom: row.guidePartenaireNom ?? undefined,
    guidePartenaireUrl: row.guidePartenaireUrl ?? undefined,
    coproVerifiee: row.coproVerifiee,
    coproVerifieeLe: row.coproVerifieeLe ?? undefined,
    cutoffJours: row.cutoffJours,
    bufferJours: row.bufferJours,
    strategiePrix: row.strategiePrix as Logement["strategiePrix"],
    modeReservation:
      (row.modeReservation as Logement["modeReservation"]) ?? "demande",
    capaciteMax: row.capaciteMax,
    numeroEnregistrement: row.numeroEnregistrement,
    enregistrementObligatoire: row.enregistrementObligatoire,
    publication: row.publication as Logement["publication"],
    statut: row.statut as Logement["statut"],
    zoneId: row.zoneId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class DrizzleLogementRepository
  implements
    LogementRepository,
    ProlongationLogementRepository,
    EnregistrementLogementRepository
{
  async creer(data: CreerLogementData): Promise<Logement> {
    return withTenant(data.tenantId, async (tx) => {
      const [row] = await tx
        .insert(logements)
        .values({
          tenantId: data.tenantId,
          code: data.code,
          nom: data.nom,
          adresse: data.adresse,
          modeReservation: data.modeReservation ?? "instant",
          capaciteMax: data.capaciteMax ?? null,
        })
        .returning();

      if (!row) throw new Error("Création du logement : aucune ligne retournée.");
      return versDomaine(row);
    });
  }

  async listerParTenant(
    tenantId: string,
    zoneId?: string,
  ): Promise<Logement[]> {
    return withTenant(tenantId, async (tx) => {
      const rows = await tx
        .select()
        .from(logements)
        .where(
          and(
            eq(logements.tenantId, tenantId),
            zoneId ? eq(logements.zoneId, zoneId) : undefined,
          ),
        );
      return rows.map(versDomaine);
    });
  }

  async trouverParCode(
    tenantId: string,
    code: string,
  ): Promise<Logement | null> {
    return withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .select()
        .from(logements)
        .where(
          and(eq(logements.tenantId, tenantId), eq(logements.code, code)),
        )
        .limit(1);
      return row ? versDomaine(row) : null;
    });
  }

  async trouverParId(
    tenantId: string,
    id: string,
  ): Promise<Logement | null> {
    return withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .select()
        .from(logements)
        .where(and(eq(logements.tenantId, tenantId), eq(logements.id, id)))
        .limit(1);
      return row ? versDomaine(row) : null;
    });
  }

  async mettreAJourGuide(
    tenantId: string,
    id: string,
    data: {
      checkinHeure: string | null;
      checkinInstructions: string | null;
      wifiSsid: string | null;
      wifiPassword: string | null;
      regles: string | null;
      urgenceTel: string | null;
      guideTexte: string | null;
      guidePartenaireNom: string | null;
      guidePartenaireUrl: string | null;
    },
  ): Promise<Logement | null> {
    await withTenant(tenantId, async (tx) => {
      await tx
        .update(logements)
        .set({
          checkinHeure: data.checkinHeure,
          checkinInstructions: data.checkinInstructions,
          wifiSsid: data.wifiSsid,
          wifiPassword: data.wifiPassword,
          regles: data.regles,
          urgenceTel: data.urgenceTel,
          guideTexte: data.guideTexte,
          guidePartenaireNom: data.guidePartenaireNom,
          guidePartenaireUrl: data.guidePartenaireUrl,
          updatedAt: new Date(),
        })
        .where(and(eq(logements.tenantId, tenantId), eq(logements.id, id)));
    });
    return this.trouverParId(tenantId, id);
  }

  async mettreAJourWifiInvite(
    tenantId: string,
    id: string,
    data: {
      ssid: string;
      cle: string;
      externalId: string | null;
      expireLe: Date | null;
    },
  ): Promise<Logement | null> {
    await withTenant(tenantId, async (tx) => {
      await tx
        .update(logements)
        .set({
          wifiSsid: data.ssid,
          wifiPassword: data.cle,
          wifiInviteExternalId: data.externalId,
          wifiInviteExpireLe: data.expireLe,
          updatedAt: new Date(),
        })
        .where(and(eq(logements.tenantId, tenantId), eq(logements.id, id)));
    });
    return this.trouverParId(tenantId, id);
  }

  async mettreAJourWifiPrincipal(
    tenantId: string,
    id: string,
    data: { ssid: string; password: string },
  ): Promise<Logement | null> {
    await withTenant(tenantId, async (tx) => {
      await tx
        .update(logements)
        .set({
          wifiPrincipalSsid: data.ssid,
          wifiPrincipalPassword: data.password,
          updatedAt: new Date(),
        })
        .where(and(eq(logements.tenantId, tenantId), eq(logements.id, id)));
    });
    return this.trouverParId(tenantId, id);
  }

  /**
   * Rattache le logement à un site (box HA de l'appartement). C'est ce lien
   * qui permet à l'agent local de savoir quelles commandes concernent sa box.
   * `null` détache le logement : aucun agent ne sera sollicité.
   */
  async definirSite(
    tenantId: string,
    id: string,
    siteId: string | null,
  ): Promise<Logement | null> {
    await withTenant(tenantId, async (tx) => {
      await tx
        .update(logements)
        .set({ siteId, updatedAt: new Date() })
        .where(and(eq(logements.tenantId, tenantId), eq(logements.id, id)));
    });
    return this.trouverParId(tenantId, id);
  }

  async definirCopro(
    tenantId: string,
    id: string,
    verifiee: boolean,
  ): Promise<Logement | null> {
    await withTenant(tenantId, async (tx) => {
      await tx
        .update(logements)
        .set({
          coproVerifiee: verifiee,
          coproVerifieeLe: verifiee ? new Date() : null,
          updatedAt: new Date(),
        })
        .where(and(eq(logements.tenantId, tenantId), eq(logements.id, id)));
    });
    return this.trouverParId(tenantId, id);
  }

  async definirCutoff(
    tenantId: string,
    id: string,
    jours: number,
  ): Promise<Logement | null> {
    await withTenant(tenantId, async (tx) => {
      await tx
        .update(logements)
        .set({ cutoffJours: jours, updatedAt: new Date() })
        .where(and(eq(logements.tenantId, tenantId), eq(logements.id, id)));
    });
    return this.trouverParId(tenantId, id);
  }

  async definirCapaciteMax(
    tenantId: string,
    id: string,
    capaciteMax: number | null,
  ): Promise<Logement | null> {
    await withTenant(tenantId, async (tx) => {
      await tx
        .update(logements)
        .set({ capaciteMax, updatedAt: new Date() })
        .where(and(eq(logements.tenantId, tenantId), eq(logements.id, id)));
    });
    return this.trouverParId(tenantId, id);
  }

  async definirBuffer(
    tenantId: string,
    id: string,
    jours: number,
  ): Promise<Logement | null> {
    await withTenant(tenantId, async (tx) => {
      await tx
        .update(logements)
        .set({ bufferJours: jours, updatedAt: new Date() })
        .where(and(eq(logements.tenantId, tenantId), eq(logements.id, id)));
    });
    return this.trouverParId(tenantId, id);
  }

  async definirStrategiePrix(
    tenantId: string,
    id: string,
    strategie: Logement["strategiePrix"],
  ): Promise<Logement | null> {
    await withTenant(tenantId, async (tx) => {
      await tx
        .update(logements)
        .set({ strategiePrix: strategie, updatedAt: new Date() })
        .where(and(eq(logements.tenantId, tenantId), eq(logements.id, id)));
    });
    return this.trouverParId(tenantId, id);
  }

  async changerStatut(
    tenantId: string,
    id: string,
    statut: Logement["statut"],
  ): Promise<Logement | null> {
    await withTenant(tenantId, async (tx) => {
      await tx
        .update(logements)
        .set({ statut, updatedAt: new Date() })
        .where(and(eq(logements.tenantId, tenantId), eq(logements.id, id)));
    });
    return this.trouverParId(tenantId, id);
  }

  async changerPublication(
    tenantId: string,
    id: string,
    publication: Logement["publication"],
  ): Promise<Logement | null> {
    await withTenant(tenantId, async (tx) => {
      await tx
        .update(logements)
        .set({ publication, updatedAt: new Date() })
        .where(and(eq(logements.tenantId, tenantId), eq(logements.id, id)));
    });
    return this.trouverParId(tenantId, id);
  }

  /** Numéro d'enregistrement et obligation de la commune (spec 011, FR-015). */
  async definirEnregistrement(
    tenantId: string,
    id: string,
    data: EnregistrementLogementData,
  ): Promise<Logement | null> {
    await withTenant(tenantId, async (tx) => {
      await tx
        .update(logements)
        .set({
          numeroEnregistrement: data.numeroEnregistrement,
          enregistrementObligatoire: data.enregistrementObligatoire,
          updatedAt: new Date(),
        })
        .where(and(eq(logements.tenantId, tenantId), eq(logements.id, id)));
    });
    return this.trouverParId(tenantId, id);
  }

  /**
   * Politique de prolongation (spec 008). Un seul UPDATE : les deux colonnes
   * forment un choix unique, les écrire séparément laisserait un état
   * intermédiaire où la politique et sa remise se contredisent.
   */
  async definirProlongation(
    tenantId: string,
    id: string,
    data: { politique: string; remiseBp: number },
  ): Promise<Logement | null> {
    await withTenant(tenantId, async (tx) => {
      await tx
        .update(logements)
        .set({
          prolongationPolitique: data.politique,
          prolongationRemiseBp: data.remiseBp,
          updatedAt: new Date(),
        })
        .where(and(eq(logements.tenantId, tenantId), eq(logements.id, id)));
    });
    return this.trouverParId(tenantId, id);
  }
  async assignerZone(
    tenantId: string,
    logementId: string,
    zoneId: string | null,
  ): Promise<void> {
    await withTenant(tenantId, async (tx) => {
      if (zoneId !== null) {
        const [zone] = await tx
          .select({ id: zonesOperationnelles.id })
          .from(zonesOperationnelles)
          .where(
            and(
              eq(zonesOperationnelles.tenantId, tenantId),
              eq(zonesOperationnelles.id, zoneId),
            ),
          )
          .limit(1);
        if (!zone) {
          throw new ErreurMetier(
            "ZONE_INVALIDE",
            "Zone introuvable pour ce tenant.",
          );
        }
      }

      const [misAJour] = await tx
        .update(logements)
        .set({ zoneId, updatedAt: new Date() })
        .where(
          and(eq(logements.tenantId, tenantId), eq(logements.id, logementId)),
        )
        .returning({ id: logements.id });
      if (!misAJour) {
        throw new ErreurMetier(
          "LOGEMENT_INTROUVABLE",
          "Logement introuvable pour ce tenant.",
        );
      }
    });
  }

  /** FR-051 : liste minimale (id, nom, code, zone) pour l'écran des zones. */
  async listerZones(tenantId: string): Promise<
    { id: string; nom: string; code: string; zoneId: string | null }[]
  > {
    return withTenant(tenantId, async (tx) => {
      const rows = await tx
        .select({
          id: logements.id,
          nom: logements.nom,
          code: logements.code,
          zoneId: logements.zoneId,
        })
        .from(logements)
        .where(eq(logements.tenantId, tenantId));
      return rows;
    });
  }
}
