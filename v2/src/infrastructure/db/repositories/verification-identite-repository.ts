import { and, asc, eq, gte, lte, ne } from "drizzle-orm";
import type {
  FicheVerificationVue,
  FiltreVerifications,
  VerificationIdentiteRepository,
} from "@/application/ports/verification-identite-repository";
import type { MiseAJourVerification } from "@/domain/verification-identite";
import { withTenant } from "../client";
import { fichesPolice, logements, reservations } from "../schema";

type Ligne = {
  fiche: typeof fichesPolice.$inferSelect;
  reservationRef: string;
  clientNom: string | null;
  debut: string;
  fin: string;
  logementNom: string;
};

function versVue(ligne: Ligne): FicheVerificationVue {
  return {
    id: ligne.fiche.id,
    tenantId: ligne.fiche.tenantId,
    reservationId: ligne.fiche.reservationId,
    ref: ligne.fiche.ref,
    nom: ligne.fiche.nom,
    prenoms: ligne.fiche.prenoms,
    nationalite: ligne.fiche.nationalite,
    dateNaissance: ligne.fiche.dateNaissance,
    lieuNaissance: ligne.fiche.lieuNaissance,
    domicile: ligne.fiche.domicile,
    telephone: ligne.fiche.telephone,
    email: ligne.fiche.email,
    verificationStatut:
      ligne.fiche.verificationStatut as FicheVerificationVue["verificationStatut"],
    verifieLe: ligne.fiche.verifieLe,
    verifiePar: ligne.fiche.verifiePar,
    motifRefus: ligne.fiche.motifRefus,
    reservationRef: ligne.reservationRef,
    clientNom: ligne.clientNom,
    debut: ligne.debut,
    fin: ligne.fin,
    logementNom: ligne.logementNom,
  };
}

const SELECTION = {
  fiche: fichesPolice,
  reservationRef: reservations.ref,
  clientNom: reservations.clientNom,
  debut: reservations.debut,
  fin: reservations.fin,
  logementNom: logements.nom,
};

export class DrizzleVerificationIdentiteRepository
  implements VerificationIdentiteRepository
{
  async listerPourVerification(
    tenantId: string,
    filtre: FiltreVerifications = {},
  ): Promise<FicheVerificationVue[]> {
    const conditions = [eq(fichesPolice.tenantId, tenantId)];
    if (filtre.du) conditions.push(gte(reservations.fin, filtre.du));
    if (filtre.au) conditions.push(lte(reservations.debut, filtre.au));
    if (filtre.statut) {
      conditions.push(eq(fichesPolice.verificationStatut, filtre.statut));
    }
    const limite = Math.max(1, Math.min(filtre.limite ?? 200, 500));

    return withTenant(tenantId, async (tx) => {
      const rows = await tx
        .select(SELECTION)
        .from(fichesPolice)
        .innerJoin(
          reservations,
          and(
            eq(reservations.id, fichesPolice.reservationId),
            eq(reservations.tenantId, fichesPolice.tenantId),
          ),
        )
        .innerJoin(
          logements,
          and(
            eq(logements.id, fichesPolice.logementId),
            eq(logements.tenantId, fichesPolice.tenantId),
          ),
        )
        .where(and(...conditions))
        .orderBy(asc(reservations.debut), asc(fichesPolice.createdAt))
        .limit(limite);
      return rows.map(versVue);
    });
  }

  async trouverParId(
    tenantId: string,
    ficheId: string,
  ): Promise<FicheVerificationVue | null> {
    return withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .select(SELECTION)
        .from(fichesPolice)
        .innerJoin(
          reservations,
          and(
            eq(reservations.id, fichesPolice.reservationId),
            eq(reservations.tenantId, fichesPolice.tenantId),
          ),
        )
        .innerJoin(
          logements,
          and(
            eq(logements.id, fichesPolice.logementId),
            eq(logements.tenantId, fichesPolice.tenantId),
          ),
        )
        .where(
          and(
            eq(fichesPolice.tenantId, tenantId),
            eq(fichesPolice.id, ficheId),
          ),
        )
        .limit(1);
      return row ? versVue(row) : null;
    });
  }

  async decider(
    tenantId: string,
    ficheId: string,
    miseAJour: MiseAJourVerification,
  ): Promise<boolean> {
    return withTenant(tenantId, async (tx) => {
      const misesAJour = await tx
        .update(fichesPolice)
        .set({
          verificationStatut: miseAJour.statut,
          verifieLe: miseAJour.verifieLe,
          verifiePar: miseAJour.verifiePar,
          motifRefus: miseAJour.motifRefus,
        })
        .where(
          and(
            eq(fichesPolice.tenantId, tenantId),
            eq(fichesPolice.id, ficheId),
            ne(fichesPolice.verificationStatut, "verifiee"),
          ),
        )
        .returning({ id: fichesPolice.id });
      return misesAJour.length > 0;
    });
  }
}
