import { fail, isRedirect, redirect } from "@sveltejs/kit";
import { PlanifierMenage } from "@/application/use-cases/menage";
import { ConfigurerReferentielMenage } from "@/application/use-cases/menage-referentiel";
import { aujourdHuiIso } from "@/application/use-cases/inventaire";
import { ErreurMetier } from "@/domain/erreurs";
import { exigerGestionLogement, filtrerParPerimetre } from "@/domain/perimetre";
import {
  avancementMenage,
  avancementPieces,
  piecesDepuisTaches,
  statistiquesMenage,
} from "@/domain/menage";
import { withTenant } from "@/infrastructure/db/client";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { DrizzleMenageReferentielRepository } from "@/infrastructure/db/repositories/menage-referentiel-repository";
import { DrizzleMenagesRepository } from "@/infrastructure/db/repositories/menages-repository";
import { DrizzleReservationRepository } from "@/infrastructure/db/repositories/reservation-repository";
import { auditLogs } from "@/infrastructure/db/schema";
import { formaterEuros } from "@/lib/format";
import { logErreur } from "@/lib/logger";
import { perimetreDeSession } from "@/lib/server/perimetre";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import type { Actions, PageServerLoad } from "./$types";
import { langueRequete } from "@/lib/server/langue";
import { traductionsMenage } from "@/lib/i18n-menage";
import { traductionsNavigation } from "@/lib/i18n-nav";

export const load: PageServerLoad = async (event) => {
  const langue = langueRequete(event);

  const t = traductionsMenage(langue);
  const tNav = traductionsNavigation(langue);
  const session = requireRole(event, ["admin", "hote"]);
  const tenantId = tenantIdDeSession(session);
  const logements = filtrerParPerimetre(
    await perimetreDeSession(session, tenantId),
    await new DrizzleLogementRepository().listerParTenant(tenantId),
  );
  const logement =
    logements.find((entree) => entree.id === event.url.searchParams.get("logement")) ??
    logements[0];

  if (!logement) {
    return { t, tNav,
      langue,
      vide: true,
      logements: [],
      ref: `men-${crypto.randomUUID()}`,
      aujourdHui: aujourdHuiIso(),
      sejours: [],
      sejourChoisi: null,
      menages: [],
      referentiel: null,
      statistiques: { scoreMoyen: null, coutMoyenCentimes: null, dureeMoyenneMinutes: null, alerteQualite: false },
    };
  }

  const menages = await new DrizzleMenagesRepository().listerParLogement(
    tenantId,
    logement.id,
  );
  // FR-035 : la checklist d'un nouveau ménage part du référentiel du logement
  // (le modèle LCD Parc tant qu'aucune version n'a été enregistrée).
  const referentiel = await new ConfigurerReferentielMenage(
    new DrizzleMenageReferentielRepository(),
  ).lister(tenantId, logement.id);
  const aujourdHui = aujourdHuiIso();
  // FR-026 : filtre logement + séjours non terminés appliqués en SQL, avec
  // une borne de 8 lignes, au lieu de charger tout le tenant en mémoire.
  const sejours = await new DrizzleReservationRepository().listerPage(
    tenantId,
    {
      logementId: logement.id,
      finMin: aujourdHui,
      limite: 8,
      decalage: 0,
      ordre: "fin-asc",
    },
  );
  const sejourChoisi = sejours.find(
    (reservation) => reservation.id === event.url.searchParams.get("reservation"),
  );
  const statuts = { planifie: t.statutPlanifie, fait: t.statutFait };

  return { t, tNav,
    langue,
    vide: false,
    logements: logements.map((entree) => ({ id: entree.id, nom: entree.nom })),
    logement: { id: logement.id, nom: logement.nom },
    ref: `men-${crypto.randomUUID()}`,
    aujourdHui,
    sejours: sejours.map((sejour) => ({
      id: sejour.id,
      ref: sejour.ref,
      clientNom: sejour.clientNom ?? null,
      debut: sejour.debut,
      fin: sejour.fin,
    })),
    sejourChoisi: sejourChoisi
      ? { id: sejourChoisi.id, date: sejourChoisi.fin }
      : null,
    menages: menages.map((menage) => {
      const avancement = avancementMenage(menage.taches);
      const parPiece = avancementPieces(piecesDepuisTaches(menage.taches));
      return {
        id: menage.id,
        date: menage.date,
        sejour: menage.reservationId ? t.sejourLie : t.sansSejour,
        avancement: `${avancement.faites} / ${avancement.total}`,
        pieces: `${parPiece.pieces.filter((piece) => piece.complete).length} / ${parPiece.pieces.length}`,
        statut: statuts[menage.statut] ?? menage.statut,
        notes: menage.notes || "—",
        score: menage.score === null ? "—" : `${menage.score} / 5`,
        cout: menage.coutCentimes === null ? "—" : formaterEuros(menage.coutCentimes),
        duree: menage.dureeMinutes === null ? "—" : `${menage.dureeMinutes} min`,
      };
    }),
    referentiel: {
      personnalise: referentiel.personnalise,
      pieces: referentiel.pieces.length,
      taches: referentiel.pieces.reduce(
        (total, piece) => total + piece.taches.length,
        0,
      ),
    },
    statistiques: statistiquesMenage(menages),
  };
};

export const actions = {
  planifier: async (event) => {
    const t = traductionsMenage(langueRequete(event));
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const logementId = String(donnees.get("logementId") ?? "");

    try {
      exigerGestionLogement(
        await perimetreDeSession(session, tenantId),
        logementId,
      );
      const menage = await new PlanifierMenage(
        new DrizzleMenagesRepository(),
        new DrizzleReservationRepository(),
        new DrizzleLogementRepository(),
        new DrizzleMenageReferentielRepository(),
      ).executer({
        tenantId,
        logementId,
        reservationId: String(donnees.get("reservationId") ?? "") || null,
        ref: String(donnees.get("ref") ?? ""),
        date: String(donnees.get("date") ?? ""),
        notes: String(donnees.get("notes") ?? ""),
      });

      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "menage.planifier",
          cible: menage.id,
          ref: menage.ref,
          payload: { logementId, date: menage.date },
        }),
      );

      redirect(303, `/hote/menage/${menage.id}`);
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (error instanceof ErreurMetier) {
        return fail(400, { ok: false, message: error.message });
      }
      logErreur("menage.planifier", error, { tenantId });
      return fail(500, { ok: false, message: t.erreurInattendue });
    }
  },
} satisfies Actions;
