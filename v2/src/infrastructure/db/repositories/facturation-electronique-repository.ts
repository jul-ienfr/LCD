import { and, asc, desc, eq, sql } from "drizzle-orm";
import type {
  CreerFactureEntranteData,
  EmissionElectroniqueData,
  FacturationElectroniqueRepository,
} from "@/application/ports/facturation-electronique-repository";
import type { Facture, FactureLigne } from "@/domain/facture";
import type {
  FactureEntrante,
  StatutFactureEntrante,
} from "@/domain/facture-entrante";
import type {
  FormatElectronique,
  ParametresFacturationElectronique,
  StatutElectronique,
} from "@/domain/facturation-electronique";
import { withTenant } from "../client";
import {
  factureLignes,
  factures,
  facturesEntrantes,
  parametresFacturationElectronique,
} from "../schema";

type RowFacture = typeof factures.$inferSelect;

function versFacture(row: RowFacture, lignes: FactureLigne[]): Facture {
  return {
    id: row.id,
    tenantId: row.tenantId,
    logementId: row.logementId,
    reservationId: row.reservationId,
    numero: row.numero,
    clientNom: row.clientNom,
    clientEmail: row.clientEmail,
    langue: row.langue,
    dateEmission: row.dateEmission,
    echeance: row.echeance,
    montantHtCentimes: row.montantHtCentimes,
    tvaCentimes: row.tvaCentimes,
    taxeSejourCentimes: row.taxeSejourCentimes,
    montantTtcCentimes: row.montantTtcCentimes,
    statut: row.statut as Facture["statut"],
    notes: row.notes,
    statutElectronique: row.statutElectronique as StatutElectronique,
    formatElectronique:
      (row.formatElectronique as FormatElectronique | null) ?? null,
    fichierElectronique: row.fichierElectronique,
    electroniqueTentatives: row.electroniqueTentatives,
    electroniqueDerniereErreur: row.electroniqueDerniereErreur,
    electroniqueEmiseLe: row.electroniqueEmiseLe,
    lignes,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function versEntrante(
  row: typeof facturesEntrantes.$inferSelect,
): FactureEntrante {
  return {
    id: row.id,
    tenantId: row.tenantId,
    empreinte: row.empreinte,
    format: row.format as FormatElectronique,
    numero: row.numero,
    fournisseurNom: row.fournisseurNom,
    dateEmission: row.dateEmission,
    montantHtCentimes: row.montantHtCentimes,
    tvaCentimes: row.tvaCentimes,
    montantTtcCentimes: row.montantTtcCentimes,
    devise: row.devise,
    statut: row.statut as StatutFactureEntrante,
    depenseId: row.depenseId,
    rapprocheeLe: row.rapprocheeLe,
    contenuXml: row.contenuXml,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class DrizzleFacturationElectroniqueRepository
  implements FacturationElectroniqueRepository
{
  async enregistrerEmission(
    data: EmissionElectroniqueData,
  ): Promise<Facture | null> {
    return withTenant(data.tenantId, async (tx) => {
      const [row] = await tx
        .update(factures)
        .set({
          statutElectronique: data.statut,
          formatElectronique: data.format,
          fichierElectronique: data.fichier,
          electroniqueDerniereErreur: data.erreur,
          electroniqueEmiseLe: data.emiseLe,
          electroniqueTentatives: sql`${factures.electroniqueTentatives} + 1`,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(factures.tenantId, data.tenantId),
            eq(factures.id, data.factureId),
          ),
        )
        .returning();
      if (!row) return null;
      const lignesRows = await tx
        .select()
        .from(factureLignes)
        .where(eq(factureLignes.factureId, row.id))
        .orderBy(asc(factureLignes.ordre));
      return versFacture(
        row,
        lignesRows.map((ligne) => ({
          id: ligne.id,
          designation: ligne.designation,
          quantite: ligne.quantite,
          prixUnitaireCentimes: ligne.prixUnitaireCentimes,
          totalCentimes: ligne.totalCentimes,
        })),
      );
    });
  }

  async trouverParametres(
    tenantId: string,
  ): Promise<ParametresFacturationElectronique | null> {
    return withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .select()
        .from(parametresFacturationElectronique)
        .where(eq(parametresFacturationElectronique.tenantId, tenantId))
        .limit(1);
      if (!row) return null;
      return {
        tenantId: row.tenantId,
        pays: row.pays,
        formats: row.formats as FormatElectronique[],
      };
    });
  }

  async enregistrerParametres(
    params: ParametresFacturationElectronique,
  ): Promise<ParametresFacturationElectronique> {
    return withTenant(params.tenantId, async (tx) => {
      const [row] = await tx
        .insert(parametresFacturationElectronique)
        .values({
          tenantId: params.tenantId,
          pays: params.pays,
          formats: params.formats,
        })
        .onConflictDoUpdate({
          target: parametresFacturationElectronique.tenantId,
          set: {
            pays: params.pays,
            formats: params.formats,
            updatedAt: new Date(),
          },
        })
        .returning();
      if (!row) throw new Error("Paramètres de facturation : aucune ligne retournée.");
      return {
        tenantId: row.tenantId,
        pays: row.pays,
        formats: row.formats as FormatElectronique[],
      };
    });
  }

  async trouverEntranteParEmpreinte(
    tenantId: string,
    empreinte: string,
  ): Promise<FactureEntrante | null> {
    return withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .select()
        .from(facturesEntrantes)
        .where(
          and(
            eq(facturesEntrantes.tenantId, tenantId),
            eq(facturesEntrantes.empreinte, empreinte),
          ),
        )
        .limit(1);
      return row ? versEntrante(row) : null;
    });
  }

  async trouverEntrante(
    tenantId: string,
    id: string,
  ): Promise<FactureEntrante | null> {
    return withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .select()
        .from(facturesEntrantes)
        .where(
          and(
            eq(facturesEntrantes.tenantId, tenantId),
            eq(facturesEntrantes.id, id),
          ),
        )
        .limit(1);
      return row ? versEntrante(row) : null;
    });
  }

  async creerEntrante(data: CreerFactureEntranteData): Promise<FactureEntrante> {
    return withTenant(data.tenantId, async (tx) => {
      const [row] = await tx
        .insert(facturesEntrantes)
        .values({
          tenantId: data.tenantId,
          empreinte: data.empreinte,
          format: data.format,
          numero: data.numero,
          fournisseurNom: data.fournisseurNom,
          dateEmission: data.dateEmission,
          montantHtCentimes: data.montantHtCentimes,
          tvaCentimes: data.tvaCentimes,
          montantTtcCentimes: data.montantTtcCentimes,
          contenuXml: data.contenuXml,
        })
        .returning();
      if (!row) throw new Error("Facture entrante : aucune ligne retournée.");
      return versEntrante(row);
    });
  }

  async listerEntrantes(tenantId: string): Promise<FactureEntrante[]> {
    return withTenant(tenantId, async (tx) => {
      const rows = await tx
        .select()
        .from(facturesEntrantes)
        .where(eq(facturesEntrantes.tenantId, tenantId))
        .orderBy(desc(facturesEntrantes.dateEmission), desc(facturesEntrantes.createdAt));
      return rows.map(versEntrante);
    });
  }

  async rapprocherEntrante(
    tenantId: string,
    id: string,
    depenseId: string,
  ): Promise<FactureEntrante | null> {
    return withTenant(tenantId, async (tx) => {
      const maintenant = new Date();
      const [row] = await tx
        .update(facturesEntrantes)
        .set({
          statut: "rapprochee",
          depenseId,
          rapprocheeLe: maintenant,
          updatedAt: maintenant,
        })
        .where(
          and(
            eq(facturesEntrantes.tenantId, tenantId),
            eq(facturesEntrantes.id, id),
          ),
        )
        .returning();
      return row ? versEntrante(row) : null;
    });
  }
}
