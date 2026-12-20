import { isRedirect, redirect } from "@sveltejs/kit";
import { exigerGestionLogement, filtrerParPerimetre } from "@/domain/perimetre";
import { ConvertirDemandeEnReservation } from "@/application/use-cases/convertir-demande";
import { QualifierDemande } from "@/application/use-cases/qualifier-demande";
import { DemanderReservationDirecte } from "@/application/use-cases/reservation-directe";
import { ErreurMetier } from "@/domain/erreurs";
import { withTenant } from "@/infrastructure/db/client";
import { DrizzleBlocageRepository } from "@/infrastructure/db/repositories/blocage-repository";
import { DrizzleDemandeSejourRepository } from "@/infrastructure/db/repositories/demande-sejour-repository";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { DrizzleReservationRepository } from "@/infrastructure/db/repositories/reservation-repository";
import { DrizzleRestrictionSejourRepository } from "@/infrastructure/db/repositories/restriction-sejour-repository";
import { DrizzleTarifRepository } from "@/infrastructure/db/repositories/tarif-repository";
import { DrizzleTarificationRepository } from "@/infrastructure/db/repositories/tarification-repository";
import { auditLogs } from "@/infrastructure/db/schema";
import { traductionsDemandes } from "@/lib/i18n-demandes";
import { logErreur } from "@/lib/logger";
import { perimetreDeSession } from "@/lib/server/perimetre";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import { echecSaisie } from "@/lib/server/saisie";
import type { Actions, PageServerLoad } from "./$types";
import { langueRequete } from "@/lib/server/langue";

function texte(donnees: FormData, nom: string): string {
  return String(donnees.get(nom) ?? "").trim();
}

const STATUTS_FILTRE = ["nouvelle", "qualifiee", "convertie", "refusee"] as const;

export const load: PageServerLoad = async (event) => {
  const langue = langueRequete(event);
  const t = traductionsDemandes(langueRequete(event));
  const session = requireRole(event, ["admin", "hote"]);
  const tenantId = tenantIdDeSession(session);
  const filtre = event.url.searchParams.get("statut") ?? "";
  const statut = STATUTS_FILTRE.find((valeur) => valeur === filtre);

  const demandesBrutes =
    await new DrizzleDemandeSejourRepository().listerParTenant(tenantId, statut);
  const logements = filtrerParPerimetre(
    await perimetreDeSession(session, tenantId),
    await new DrizzleLogementRepository().listerParTenant(tenantId),
  );
  const ids = new Set(logements.map((logement) => logement.id));
  // Une demande sans logement (question générale) reste aux comptes qui
  // gèrent tout le parc.
  const demandes = demandesBrutes.filter(
    (demande) => demande.logementId !== null && ids.has(demande.logementId),
  );

  return {
    t: traductionsDemandes(langueRequete(event)),
    statut: statut ?? "",
    statuts: STATUTS_FILTRE,
    demandes: demandes.map((demande) => ({
      id: demande.id,
      ref: demande.ref,
      nom: demande.nom,
      email: demande.email,
      telephone: demande.telephone,
      arrivee: demande.arrivee,
      depart: demande.depart,
      voyageurs: demande.voyageurs,
      message: demande.message,
      statut: demande.statut,
      motifRefus: demande.motifRefus,
      logementId: demande.logementId,
      reservationId: demande.reservationId,
      source: demande.source,
      creeLe: demande.createdAt.toISOString().slice(0, 16).replace("T", " "),
    })),
    logements: logements.map((logement) => ({
      id: logement.id,
      nom: logement.nom,
    })),
    erreur: event.url.searchParams.get("erreur"),
    ok: event.url.searchParams.get("ok"),
  };
};

function demanderReservation(): DemanderReservationDirecte {
  return new DemanderReservationDirecte(
    new DrizzleTarifRepository(),
    new DrizzleReservationRepository(),
    new DrizzleBlocageRepository(),
    new DrizzleLogementRepository(),
    new DrizzleRestrictionSejourRepository(),
    new DrizzleTarificationRepository(),
  );
}

export const actions: Actions = {
  qualifier: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const id = texte(donnees, "id");
    const statut = texte(donnees, "statut") === "refusee" ? "refusee" : "qualifiee";

    try {
      const demande = await new QualifierDemande(
        new DrizzleDemandeSejourRepository(),
      ).executer({
        tenantId,
        demandeId: id,
        statut,
        motifRefus: texte(donnees, "motifRefus") || null,
      });
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "demande.statut",
          cible: demande.id,
          ref: demande.ref,
          payload: { statut: demande.statut, motifRefus: demande.motifRefus },
        }),
      );
      redirect(303, `/hote/demandes?ok=${encodeURIComponent(demande.statut)}`);
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (error instanceof ErreurMetier) {
        return echecSaisie(donnees, error.message);
      }
      logErreur("demandes.qualifier", error, { tenantId, id });
      return echecSaisie(donnees, "demande");
    }
  },

  convertir: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const id = texte(donnees, "id");
    const logementId = texte(donnees, "logementId") || undefined;

    try {
      // Convertir écrit un séjour : le logement visé (celui de la demande ou
      // celui choisi) doit être dans le périmètre au niveau `gestion`.
      const depotDemandes = new DrizzleDemandeSejourRepository();
      const demande = await depotDemandes.trouverParId(tenantId, id);
      if (!demande) return echecSaisie(donnees, "demande");
      exigerGestionLogement(
        await perimetreDeSession(session, tenantId),
        logementId ?? demande.logementId ?? "",
      );
      const resultat = await new ConvertirDemandeEnReservation(
        depotDemandes,
        demanderReservation(),
      ).executer({ tenantId, demandeId: id, logementId });
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "demande.convertir",
          cible: resultat.demande.id,
          ref: resultat.demande.ref,
          payload: {
            reservationId: resultat.reservationId,
            dejaConvertie: resultat.dejaConvertie,
          },
        }),
      );
      redirect(
        303,
        `/hote/demandes?ok=${encodeURIComponent(resultat.reservationId)}`,
      );
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (error instanceof ErreurMetier) {
        return echecSaisie(donnees, error.message);
      }
      logErreur("demandes.convertir", error, { tenantId, id });
      return echecSaisie(donnees, "demande");
    }
  },
};
