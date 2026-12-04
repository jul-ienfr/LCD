import { isRedirect, redirect } from "@sveltejs/kit";
import { commissionBpValide, formaterCommissionBp } from "@/domain/commission";
import {
  chargesMensuellesValides,
  datesMandatValides,
  MODES_MANDAT,
  modeMandatValide,
  notesMandatValides,
  STATUTS_MANDAT,
  statutMandatValide,
} from "@/domain/mandat";
import {
  VISIBILITE_PREUVES_DEFAUT,
  VISIBILITES_PREUVES,
  visibilitePreuvesValide,
} from "@/domain/visibilite-proprietaire";
import { withTenant } from "@/infrastructure/db/client";
import { DrizzleLogementProprietaireRepository } from "@/infrastructure/db/repositories/logement-proprietaire-repository";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { DrizzleUserRepository } from "@/infrastructure/db/repositories/user-repository";
import { auditLogs } from "@/infrastructure/db/schema";
import { centimesDepuisSaisie, formaterEuros } from "@/lib/format";
import { filtrerParPerimetre } from "@/domain/perimetre";
import { logErreur } from "@/lib/logger";
import { exigerConfirmation } from "@/lib/server/confirmation";
import { perimetreDeSession } from "@/lib/server/perimetre";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import { echecSaisie } from "@/lib/server/saisie";
import type { Actions, PageServerLoad } from "./$types";
import { langueRequete } from "@/lib/server/langue";

function texte(donnees: FormData, nom: string): string {
  return String(donnees.get(nom) ?? "").trim();
}

export const load: PageServerLoad = async (event) => {
  const session = requireRole(event, ["admin", "hote"]);
  const tenantId = tenantIdDeSession(session);

  const [proprietaires, logements, assignations] = await Promise.all([
    new DrizzleUserRepository().listerParRole(tenantId, "proprietaire"),
    filtrerParPerimetre(
      await perimetreDeSession(session, tenantId),
      await new DrizzleLogementRepository().listerParTenant(tenantId),
    ),
    new DrizzleLogementProprietaireRepository().listerAssignations(tenantId),
  ]);

  const parUser = new Map(proprietaires.map((utilisateur) => [utilisateur.id, utilisateur]));
  const parLogement = new Map(logements.map((logement) => [logement.id, logement]));
  const langue = langueRequete(event);

  return {
    langue,
    proprietaires: proprietaires.map((utilisateur) => ({
      id: utilisateur.id,
      name: utilisateur.name,
      email: utilisateur.email,
    })),
    logements: logements.map((logement) => ({
      id: logement.id,
      nom: logement.nom,
      code: logement.code,
    })),
    assignations: assignations.map((assignation) => ({
      logementId: assignation.logementId,
      userId: assignation.userId,
      logement: parLogement.get(assignation.logementId)?.nom ?? assignation.logementId,
      proprietaire: parUser.get(assignation.userId)?.name ?? assignation.userId,
      email: parUser.get(assignation.userId)?.email ?? "",
      mode: assignation.mode,
      statut: assignation.statut,
      commission: formaterCommissionBp(assignation.commissionBp),
      charges: formaterEuros(assignation.chargesMensuellesCentimes),
      dateDebut: assignation.dateDebut,
      dateFin: assignation.dateFin,
      notes: assignation.notes,
      visibilite: assignation.visibilitePreuves,
    })),
    modes: MODES_MANDAT.map((mode) => ({ id: mode })),
    statuts: STATUTS_MANDAT.map((statut) => ({ id: statut })),
    visibilites: VISIBILITES_PREUVES.map((valeur) => ({ id: valeur })),
    ok: event.url.searchParams.get("ok"),
    okProprietaire: event.url.searchParams.get("proprietaire"),
    okLogement: event.url.searchParams.get("logement"),
    erreur: event.url.searchParams.get("erreur"),
  };
};

export const actions = {
  assigner: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();

    const logementId = texte(donnees, "logementId");
    const userId = texte(donnees, "userId");
    const commissionBp = Math.round(Number(texte(donnees, "commission").replace(",", ".")) * 100);
    const chargesMensuellesCentimes =
      centimesDepuisSaisie(texte(donnees, "charges")) ?? 0;
    const mode = texte(donnees, "mode") || "mandat_tiers";
    const statut = texte(donnees, "statut") || "actif";
    const dateDebut = texte(donnees, "dateDebut") || null;
    const dateFin = texte(donnees, "dateFin") || null;
    const notes = texte(donnees, "notes") || null;
    // Visibilité des preuves côté propriétaire (FR-037) : absente → défaut.
    const visibiliteSaisie = texte(donnees, "visibilitePreuves");
    const visibilite = visibiliteSaisie || VISIBILITE_PREUVES_DEFAUT;

    if (!visibilitePreuvesValide(visibilite)) {
      return echecSaisie(donnees, "visibilite");
    }
    if (!commissionBpValide(commissionBp)) {
      return echecSaisie(donnees, "commission");
    }
    if (!chargesMensuellesValides(chargesMensuellesCentimes)) {
      return echecSaisie(donnees, "charges");
    }
    if (!modeMandatValide(mode)) return echecSaisie(donnees, "mode");
    if (!statutMandatValide(statut)) return echecSaisie(donnees, "statut");
    if (!datesMandatValides(dateDebut, dateFin)) {
      return echecSaisie(donnees, "dates");
    }
    if (!notesMandatValides(notes)) return echecSaisie(donnees, "notes");

    const commissionFinale = mode === "propre" ? 0 : commissionBp;
    let nomProprietaire = "";
    let nomLogement = "";

    try {
      const logement = await new DrizzleLogementRepository().trouverParId(tenantId, logementId);
      if (!logement) return echecSaisie(donnees, "logement");
      nomLogement = logement.nom;

      const proprietaire = await new DrizzleUserRepository().trouverParId(tenantId, userId);
      if (!proprietaire || proprietaire.role !== "proprietaire" || !proprietaire.actif) {
        return echecSaisie(donnees, "proprietaire");
      }
      nomProprietaire = proprietaire.name;

      await new DrizzleLogementProprietaireRepository().assigner(
        tenantId,
        logementId,
        userId,
        {
          commissionBp: commissionFinale,
          chargesMensuellesCentimes,
          mode,
          statut,
          dateDebut,
          dateFin,
          notes,
          visibilitePreuves: visibilite,
        },
      );

      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "proprietaire.assigner",
          cible: logementId,
          ref: proprietaire.email,
          payload: {
            logementId,
            userId,
            commissionBp: commissionFinale,
            chargesMensuellesCentimes,
            mode,
            statut,
            visibilitePreuves: visibilite,
          },
        }),
      );
    } catch (error) {
      if (isRedirect(error)) throw error;
      logErreur("proprietaires.assigner", error, { tenantId, logementId, userId });
      return echecSaisie(donnees, "inattendu", { statut: 500 });
    }

    const params = new URLSearchParams({
      ok: "assigne",
      proprietaire: nomProprietaire,
      logement: nomLogement,
    });
    redirect(303, `/hote/proprietaires?${params.toString()}`);
  },

  retirer: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const logementId = texte(donnees, "logementId");
    const userId = texte(donnees, "userId");

    // Deux étapes (FR-039) : sans `confirmation`, l'accès reste accordé.
    exigerConfirmation(donnees, {
      action: "retirer",
      retour: "/hote/proprietaires",
      cible: `${logementId}:${userId}`,
    });

    try {
      await new DrizzleLogementProprietaireRepository().retirer(tenantId, logementId, userId);
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "proprietaire.retirer",
          cible: logementId,
          ref: userId,
          payload: { logementId, userId },
        }),
      );
    } catch (error) {
      if (isRedirect(error)) throw error;
      logErreur("proprietaires.retirer", error, { tenantId, logementId, userId });
      return echecSaisie(donnees, "inattendu", { statut: 500 });
    }

    redirect(303, "/hote/proprietaires?ok=retire");
  },
} satisfies Actions;
