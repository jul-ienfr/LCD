import { isRedirect, redirect } from "@sveltejs/kit";
import { and, asc, eq, inArray, like } from "drizzle-orm";
import { ChangerStatutCaution } from "@/application/use-cases/changer-statut-caution";
import { CreerCaution } from "@/application/use-cases/creer-caution";
import { GererCaution } from "@/application/use-cases/gerer-caution";
import {
  ajouterJours,
  decalerMois,
  joursDuMois,
  moisCourant,
  moisValide,
} from "@/domain/calendrier";
import {
  LIBELLES_STATUT_CAUTION,
  planifierRepriseCaution,
  type StatutCaution,
} from "@/domain/caution";
import { ErreurMetier } from "@/domain/erreurs";
import { filtrerParLogement } from "@/domain/perimetre";
import {
  SEUIL_VALIDATION_CAUTION_CENTIMES,
  validationRequise,
} from "@/domain/validation-sensible";
import { withTenant } from "@/infrastructure/db/client";
import { creerPaiementStripe } from "@/infrastructure/adapters/paiement-stripe";
import { DrizzleCautionRepository } from "@/infrastructure/db/repositories/caution-repository";
import { DrizzleReservationRepository } from "@/infrastructure/db/repositories/reservation-repository";
import { DrizzleValidationSensibleRepository } from "@/infrastructure/db/repositories/validation-sensible-repository";
import { auditLogs } from "@/infrastructure/db/schema";
import { centimesDepuisSaisie, formaterEuros } from "@/lib/format";
import { jourParis } from "@/lib/date-paris";
import { env } from "@/lib/env";
import { logErreur } from "@/lib/logger";
import { perimetreDeSession } from "@/lib/server/perimetre";
import {
  estSuperAdmin,
  requireRole,
  tenantIdDeSession,
} from "@/lib/server/session";
import type { Actions, PageServerLoad } from "./$types";
import { langueRequete } from "@/lib/server/langue";
import { traductionsFinance } from "@/lib/i18n-finance";
import { formaterAvecOptions } from "@/lib/i18n/formater";

const STATUTS: StatutCaution[] = ["recue", "restituee", "retenue"];

function texte(donnees: FormData, nom: string): string {
  return String(donnees.get(nom) ?? "").trim();
}

function retour(mois: string, suffixe: string): never {
  redirect(303, `/hote/cautions?mois=${encodeURIComponent(mois)}&caution=${suffixe}`);
}

export const load: PageServerLoad = async (event) => {
  const langue = langueRequete(event);

  const t = traductionsFinance(langue);
  const session = requireRole(event, ["admin", "hote", "comptable"]);
  const tenantId = tenantIdDeSession(session);
  const moisParam = event.url.searchParams.get("mois");
  const mois = moisParam && moisValide(moisParam) ? moisParam : moisCourant();
  const jours = joursDuMois(mois);
  const premier = jours[0]!;
  const dernier = jours[jours.length - 1]!;

  const perimetre = await perimetreDeSession(session, tenantId);
  const [reservationsBrutes, toutesCautionsBrutes] = await Promise.all([
    new DrizzleReservationRepository().listerParMois(
      tenantId,
      premier,
      ajouterJours(dernier, 1),
    ),
    new DrizzleCautionRepository().listerParTenant(tenantId),
  ]);
  // Une caution suit sa réservation, donc son logement : un compte restreint
  // ne voit que les cautions de son parc.
  const reservations = filtrerParLogement(perimetre, reservationsBrutes);
  const idsReservations = new Set(reservations.map((r) => r.id));
  const toutesCautions = perimetre.toutLeTenant
    ? toutesCautionsBrutes
    : toutesCautionsBrutes.filter((caution) =>
        idsReservations.has(caution.reservationId),
      );
  const peutValider =
    ["admin", "comptable"].includes(session.user.role ?? "") ||
    estSuperAdmin(session);
  const validations = peutValider
    ? await new DrizzleValidationSensibleRepository().listerParTypes(tenantId, [
        "caution_retenue",
      ])
    : [];
  const nomsReservations = new Map(
    reservations.map((reservation) => [reservation.id, reservation.ref]),
  );
  const refParCaution = new Map(
    toutesCautions.map((caution) => [
      caution.id,
      nomsReservations.get(caution.reservationId) ?? caution.reservationId,
    ]),
  );

  const ids = new Set(reservations.map((reservation) => reservation.id));
  const cautions = toutesCautions.filter((caution) => ids.has(caution.reservationId));
  const parReservation = new Map(cautions.map((caution) => [caution.reservationId, caution]));

  // Historique des gestes de caution : le journal d'audit porte déjà chaque
  // création, empreinte, capture, renouvellement et libération.
  const historiqueParCaution = new Map<
    string,
    { action: string; qui: string; date: string; montantCentimes: number | null }[]
  >();
  if (cautions.length > 0) {
    const journal = await withTenant(tenantId, (tx) =>
      tx
        .select({
          cible: auditLogs.cible,
          action: auditLogs.action,
          qui: auditLogs.qui,
          createdAt: auditLogs.createdAt,
          payload: auditLogs.payload,
        })
        .from(auditLogs)
        .where(
          and(
            eq(auditLogs.tenantId, tenantId),
            inArray(
              auditLogs.cible,
              cautions.map((caution) => caution.id),
            ),
            like(auditLogs.action, "caution.%"),
          ),
        )
        .orderBy(asc(auditLogs.createdAt))
        .limit(500),
    );
    for (const ligne of journal) {
      if (!ligne.cible) continue;
      const payload = ligne.payload;
      const montant =
        typeof payload?.montantRetenuCentimes === "number"
          ? payload.montantRetenuCentimes
          : typeof payload?.montantCentimes === "number"
            ? payload.montantCentimes
            : null;
      const liste = historiqueParCaution.get(ligne.cible) ?? [];
      liste.push({
        action: ligne.action,
        qui: ligne.qui,
        date: ligne.createdAt.toISOString().slice(0, 16).replace("T", " "),
        montantCentimes: montant,
      });
      historiqueParCaution.set(ligne.cible, liste);
    }
  }

  const aujourdHui = jourParis();
  const moisLibelle = formaterAvecOptions(new Date(`${mois}-01T12:00:00Z`), langue, { month: "long", year: "numeric" });

  return { t,
    langue,
    mois,
    moisLibelle,
    precedent: `/hote/cautions?mois=${decalerMois(mois, -1)}`,
    suivant: `/hote/cautions?mois=${decalerMois(mois, 1)}`,
    courant: `/hote/cautions?mois=${moisCourant()}`,
    reservations: reservations.map((reservation) => {
      const caution = parReservation.get(reservation.id);
      return {
        id: reservation.id,
        ref: reservation.ref,
        client: reservation.clientNom,
        debut: reservation.debut,
        fin: reservation.fin,
        caution: caution
          ? {
              id: caution.id,
              montant: formaterEuros(caution.montantCentimes),
              statut: caution.statut,
              mode: caution.mode,
              empreinteActive: Boolean(caution.empreinteId),
              expireLe: caution.expireLe
                ? caution.expireLe.toISOString().slice(0, 10)
                : null,
              expireBientot: caution.expireLe
                ? caution.expireLe.getTime() <= Date.now() + 2 * 86_400_000
                : false,
              expireAvantDepart: caution.expireLe
                ? caution.expireLe.toISOString().slice(0, 10) < reservation.fin
                : false,
              libelle: LIBELLES_STATUT_CAUTION[caution.statut],
              dateReception: caution.dateReception,
              dateRestitution: caution.dateRestitution,
              renouveleeLe: caution.renouveleeLe
                ? caution.renouveleeLe.toISOString().slice(0, 10)
                : null,
              reprise: planifierRepriseCaution({
                fin: reservation.fin,
                expireLe: caution.expireLe,
                aujourdHui,
              }),
              historique: (historiqueParCaution.get(caution.id) ?? []).map(
                (entree) => ({
                  action: entree.action,
                  qui: entree.qui,
                  date: entree.date,
                  montant:
                    entree.montantCentimes !== null
                      ? formaterEuros(entree.montantCentimes)
                      : null,
                }),
              ),
              montantRetenu:
                caution.montantRetenuCentimes > 0
                  ? formaterEuros(caution.montantRetenuCentimes)
                  : null,
              motif: caution.motifRetenue,
            }
          : null,
      };
    }),
    sansCaution: reservations
      .filter((reservation) => !parReservation.has(reservation.id))
      .map((reservation) => ({
        id: reservation.id,
        ref: reservation.ref,
        debut: reservation.debut,
        fin: reservation.fin,
      })),
    totalCaution: formaterEuros(cautions.reduce((total, caution) => total + caution.montantCentimes, 0)),
    totalRetenu: formaterEuros(
      cautions.reduce((total, caution) => total + caution.montantRetenuCentimes, 0),
    ),
    caution: event.url.searchParams.get("caution"),
    validation: event.url.searchParams.get("validation"),
    peutValider,
    seuilValidation: formaterEuros(SEUIL_VALIDATION_CAUTION_CENTIMES),
    validations: validations.map((entree) => ({
      id: entree.id,
      ref: entree.ref,
      reservation: refParCaution.get(entree.cibleId) ?? entree.ref,
      montant: formaterEuros(entree.montantCentimes),
      demandeur: entree.demandeurEmail,
      demandeLe: entree.createdAt.toISOString().slice(0, 16).replace("T", " "),
      motif:
        typeof entree.payload.motifRetenue === "string"
          ? entree.payload.motifRetenue
          : null,
      soi: entree.demandeurId === session.user.id,
    })),
  };
};

export const actions = {
  creer: async (event) => {
    const session = requireRole(event, ["admin", "hote", "comptable"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const mois = texte(donnees, "mois");
    const montantCentimes = centimesDepuisSaisie(texte(donnees, "montantEuros"));

    if (montantCentimes === null || montantCentimes <= 0) {
      retour(mois, "erreur");
    }

    try {
      const resultat = await new CreerCaution(
        new DrizzleCautionRepository(),
        new DrizzleReservationRepository(),
      ).executer({
        tenantId,
        reservationId: texte(donnees, "reservationId"),
        montantCentimes,
        notes: texte(donnees, "notes"),
      });

      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "caution.creer",
          cible: resultat.caution.id,
          ref: resultat.caution.reservationId,
          payload: { montantCentimes },
        }),
      );
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (error instanceof ErreurMetier) retour(mois, "erreur");
      logErreur("cautions.creer", error, { tenantId });
      retour(mois, "erreur");
    }

    retour(mois, "creee");
  },

  empreinte: async (event) => {
    const langue = langueRequete(event);
    const t = traductionsFinance(langue);
    const session = requireRole(event, ["admin", "hote", "comptable"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const mois = texte(donnees, "mois");
    const reservationId = texte(donnees, "reservationId");
    const montantCentimes = centimesDepuisSaisie(texte(donnees, "montantEuros"));

    if (
      !reservationId ||
      montantCentimes === null ||
      montantCentimes <= 0 ||
      !env.STRIPE_SECRET_KEY
    ) {
      retour(mois, "erreur");
    }

    try {
      const reservation = await new DrizzleReservationRepository().trouverParId(
        tenantId,
        reservationId,
      );
      if (!reservation) {
        throw new ErreurMetier("CAUTION_INVALIDE", t.errReservationIntrouvable);
      }

      const joursAvant = Math.ceil(
        (Date.parse(`${reservation.debut}T00:00:00Z`) - Date.now()) /
          86_400_000,
      );
      const base = event.url.origin;
      const queryMois = `mois=${encodeURIComponent(mois)}`;
      const resultat = await new GererCaution(
        new DrizzleCautionRepository(),
        creerPaiementStripe(),
      ).initierEmpreinte({
        tenantId,
        reservationId,
        montantCentimes,
        emailClient: reservation.clientEmail ?? undefined,
        autorisationEtendue: joursAvant > 7,
        successUrl: `${base}/hote/cautions?${queryMois}&caution=empreinte_ok`,
        cancelUrl: `${base}/hote/cautions?${queryMois}&caution=empreinte_annulee`,
      });

      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "caution.empreinte",
          cible: resultat.caution.id,
          ref: resultat.caution.reservationId,
          payload: {
            montantCentimes,
            mode: "empreinte",
            autorisationEtendue: joursAvant > 7,
          },
        }),
      );

      if (resultat.url) redirect(303, resultat.url);
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (!(error instanceof ErreurMetier)) {
        logErreur("cautions.empreinte", error, { tenantId, reservationId });
      }
      retour(mois, "erreur");
    }

    retour(mois, "ok");
  },

  capturer: async (event) => {
    const langue = langueRequete(event);
    const t = traductionsFinance(langue);
    const session = requireRole(event, ["admin", "hote", "comptable"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const mois = texte(donnees, "mois");
    const cautionId = texte(donnees, "cautionId");
    const montantRetenuCentimes = centimesDepuisSaisie(
      texte(donnees, "montantRetenuEuros"),
    );

    if (!cautionId || montantRetenuCentimes === null || montantRetenuCentimes <= 0) {
      retour(mois, "erreur");
    }

    try {
      const caution = await new DrizzleCautionRepository().trouverParId(
        tenantId,
        cautionId,
      );
      if (
        !caution ||
        caution.mode !== "empreinte" ||
        caution.statut !== "recue" ||
        !caution.empreinteId
      ) {
        throw new ErreurMetier("CAUTION_INVALIDE", t.errEmpreinteInactive);
      }
      const motif = texte(donnees, "motifRetenue").slice(0, 500) || t.captureCaution;

      if (validationRequise("caution_retenue", montantRetenuCentimes)) {
        const repo = new DrizzleValidationSensibleRepository();
        const existante = await repo.trouverEnAttente(
          tenantId,
          "caution_retenue",
          cautionId,
        );
        if (existante) {
          redirect(
            303,
            `/hote/cautions?mois=${encodeURIComponent(mois)}&validation=en_attente`,
          );
        }
        await repo.creer({
          tenantId,
          type: "caution_retenue",
          cibleId: cautionId,
          ref: caution.reservationId,
          montantCentimes: montantRetenuCentimes,
          payload: {
            captureStripe: true,
            montantRetenuCentimes,
            motifRetenue: motif,
          },
          demandeurId: session.user.id,
          demandeurEmail: session.user.email,
        });
        await withTenant(tenantId, (tx) =>
          tx.insert(auditLogs).values({
            tenantId,
            qui: session.user.email,
            action: "caution.validation_demandee",
            cible: cautionId,
            ref: caution.reservationId,
            payload: { montantRetenuCentimes, captureStripe: true },
          }),
        );
        redirect(
          303,
          `/hote/cautions?mois=${encodeURIComponent(mois)}&validation=en_attente`,
        );
      }

      await new GererCaution(
        new DrizzleCautionRepository(),
        creerPaiementStripe(),
      ).capturer({
        tenantId,
        cautionId,
        montantRetenuCentimes,
        motif,
      });

      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "caution.capture_stripe",
          cible: cautionId,
          ref: caution.reservationId,
          payload: { montantRetenuCentimes, motif },
        }),
      );
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (!(error instanceof ErreurMetier)) {
        logErreur("cautions.capturer", error, { tenantId, cautionId });
      }
      retour(mois, "erreur");
    }

    retour(mois, "ok");
  },

  rembourser: async (event) => {
    const langue = langueRequete(event);
    const t = traductionsFinance(langue);
    const session = requireRole(event, ["admin", "comptable"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const mois = texte(donnees, "mois");
    const cautionId = texte(donnees, "cautionId");

    if (!cautionId) retour(mois, "erreur");

    try {
      const caution = await new DrizzleCautionRepository().trouverParId(
        tenantId,
        cautionId,
      );
      if (
        !caution ||
        caution.mode !== "empreinte" ||
        caution.statut !== "retenue" ||
        !caution.empreinteId
      ) {
        throw new ErreurMetier("CAUTION_INVALIDE", t.errCaptureIntrouvable);
      }
      const paiement = creerPaiementStripe();
      if (!paiement.rembourser) {
        throw new ErreurMetier("CAUTION_INVALIDE", t.errRemboursementIndisponible);
      }
      const montant =
        caution.montantRetenuCentimes || caution.montantCaptureCentimes;
      await paiement.rembourser(caution.empreinteId, montant);
      await new DrizzleCautionRepository().changerStatut(tenantId, cautionId, {
        statut: "restituee",
        dateRestitution: new Date().toISOString().slice(0, 10),
        montantRetenuCentimes: 0,
      });
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "caution.rembourser",
          cible: cautionId,
          ref: caution.reservationId,
          payload: { montantCentimes: montant },
        }),
      );
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (!(error instanceof ErreurMetier)) {
        logErreur("cautions.rembourser", error, { tenantId, cautionId });
      }
      retour(mois, "erreur");
    }

    retour(mois, "ok");
  },

  renouveler: async (event) => {
    const langue = langueRequete(event);
    const t = traductionsFinance(langue);
    const session = requireRole(event, ["admin", "hote", "comptable"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const mois = texte(donnees, "mois");
    const cautionId = texte(donnees, "cautionId");

    if (!cautionId) retour(mois, "erreur");

    try {
      const caution = await new DrizzleCautionRepository().trouverParId(
        tenantId,
        cautionId,
      );
      if (!caution || caution.mode !== "empreinte" || caution.statut !== "recue") {
        throw new ErreurMetier("CAUTION_INVALIDE", t.errEmpreinteInactive);
      }
      const reservation = await new DrizzleReservationRepository().trouverParId(
        tenantId,
        caution.reservationId,
      );
      const base = event.url.origin;
      const queryMois = `mois=${encodeURIComponent(mois)}`;
      const resultat = await new GererCaution(
        new DrizzleCautionRepository(),
        creerPaiementStripe(),
      ).renouveler({
        tenantId,
        reservationId: caution.reservationId,
        montantCentimes: caution.montantCentimes,
        emailClient: reservation?.clientEmail ?? undefined,
        autorisationEtendue: true,
        successUrl: `${base}/hote/cautions?${queryMois}&caution=empreinte_ok`,
        cancelUrl: `${base}/hote/cautions?${queryMois}&caution=empreinte_annulee`,
      });
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "caution.renouvelee",
          cible: cautionId,
          ref: caution.reservationId,
          payload: { montantCentimes: caution.montantCentimes },
        }),
      );
      if (resultat.url) redirect(303, resultat.url);
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (!(error instanceof ErreurMetier)) {
        logErreur("cautions.renouveler", error, { tenantId, cautionId });
      }
      retour(mois, "erreur");
    }

    retour(mois, "ok");
  },

  liberer: async (event) => {
    const session = requireRole(event, ["admin", "hote", "comptable"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const mois = texte(donnees, "mois");
    const cautionId = texte(donnees, "cautionId");

    if (!cautionId || !env.STRIPE_SECRET_KEY) retour(mois, "erreur");

    try {
      const caution = await new GererCaution(
        new DrizzleCautionRepository(),
        creerPaiementStripe(),
      ).liberer(tenantId, cautionId);

      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "caution.liberer",
          cible: caution.id,
          ref: caution.reservationId,
          payload: { montantCentimes: caution.montantCentimes },
        }),
      );
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (!(error instanceof ErreurMetier)) {
        logErreur("cautions.liberer", error, { tenantId, cautionId });
      }
      retour(mois, "erreur");
    }

    retour(mois, "ok");
  },

  statut: async (event) => {
    const langue = langueRequete(event);
    const t = traductionsFinance(langue);
    const session = requireRole(event, ["admin", "hote", "comptable"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const mois = texte(donnees, "mois");
    const cautionId = texte(donnees, "cautionId");
    const statut = texte(donnees, "statut") as StatutCaution;

    if (!cautionId || !STATUTS.includes(statut)) retour(mois, "erreur");

    const montantRetenuCentimes = donnees.get("montantRetenuEuros")
      ? (centimesDepuisSaisie(texte(donnees, "montantRetenuEuros")) ?? 0)
      : 0;

    try {
      if (
        statut === "retenue" &&
        validationRequise("caution_retenue", montantRetenuCentimes)
      ) {
        const repo = new DrizzleValidationSensibleRepository();
        const existante = await repo.trouverEnAttente(
          tenantId,
          "caution_retenue",
          cautionId,
        );
        if (existante) {
          redirect(303, `/hote/cautions?mois=${encodeURIComponent(mois)}&validation=en_attente`);
        }
        const cautionAvant = await new DrizzleCautionRepository().trouverParId(
          tenantId,
          cautionId,
        );
        if (!cautionAvant) throw new ErreurMetier("CAUTION_INVALIDE", t.errCautionIntrouvable);
        await repo.creer({
          tenantId,
          type: "caution_retenue",
          cibleId: cautionId,
          ref: cautionAvant.reservationId,
          montantCentimes: montantRetenuCentimes,
          payload: {
            statut,
            montantRetenuCentimes,
            motifRetenue: texte(donnees, "motifRetenue"),
          },
          demandeurId: session.user.id,
          demandeurEmail: session.user.email,
        });
        await withTenant(tenantId, (tx) =>
          tx.insert(auditLogs).values({
            tenantId,
            qui: session.user.email,
            action: "caution.validation_demandee",
            cible: cautionId,
            ref: cautionAvant.reservationId,
            payload: { montantRetenuCentimes },
          }),
        );
        redirect(303, `/hote/cautions?mois=${encodeURIComponent(mois)}&validation=en_attente`);
      }

      const caution = await new ChangerStatutCaution(
        new DrizzleCautionRepository(),
      ).executer({
        tenantId,
        cautionId,
        statut,
        montantRetenuCentimes,
        motifRetenue: texte(donnees, "motifRetenue"),
      });
      if (!caution) throw new ErreurMetier("CAUTION_INVALIDE", t.errMajImpossible);

      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "caution.statut",
          cible: caution.id,
          ref: caution.reservationId,
          payload: {
            statut: caution.statut,
            montantRetenuCentimes: caution.montantRetenuCentimes,
          },
        }),
      );
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (!(error instanceof ErreurMetier)) {
        logErreur("cautions.statut", error, { tenantId, cautionId });
      }
      retour(mois, "erreur");
    }

    retour(mois, "ok");
  },

  deciderValidation: async (event) => {
    const langue = langueRequete(event);
    const t = traductionsFinance(langue);
    const session = requireRole(event, ["admin", "comptable"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const mois = texte(donnees, "mois");
    const validationId = texte(donnees, "validationId");
    const decision = texte(donnees, "decision");
    const motifDecision = texte(donnees, "motifDecision").slice(0, 500) || null;

    if (!validationId || (decision !== "approuvee" && decision !== "rejetee")) {
      redirect(303, `/hote/cautions?mois=${encodeURIComponent(mois)}&validation=erreur`);
    }

    try {
      const repo = new DrizzleValidationSensibleRepository();
      const validation = await repo.trouverParId(tenantId, validationId);
      if (
        !validation ||
        validation.statut !== "en_attente" ||
        validation.type !== "caution_retenue"
      ) {
        redirect(303, `/hote/cautions?mois=${encodeURIComponent(mois)}&validation=erreur`);
      }
      if (validation.demandeurId === session.user.id) {
        redirect(303, `/hote/cautions?mois=${encodeURIComponent(mois)}&validation=soi`);
      }

      if (decision === "approuvee" && validation.type === "caution_retenue") {
        const montantRetenuCentimes = Number(
          validation.payload.montantRetenuCentimes ?? 0,
        );
        const motifRetenue =
          typeof validation.payload.motifRetenue === "string"
            ? validation.payload.motifRetenue
            : "";
        const repoCaution = new DrizzleCautionRepository();
        const cautionAvant = await repoCaution.trouverParId(
          tenantId,
          validation.cibleId,
        );
        if (
          validation.payload.captureStripe === true &&
          cautionAvant?.mode === "empreinte"
        ) {
          await new GererCaution(
            repoCaution,
            creerPaiementStripe(),
          ).capturer({
            tenantId,
            cautionId: validation.cibleId,
            montantRetenuCentimes,
            motif: motifRetenue,
          });
        } else {
          const caution = await new ChangerStatutCaution(
            repoCaution,
          ).executer({
            tenantId,
            cautionId: validation.cibleId,
            statut: "retenue",
            montantRetenuCentimes,
            motifRetenue,
          });
          if (!caution) {
            throw new ErreurMetier("CAUTION_INVALIDE", t.errCautionIntrouvable);
          }
        }
      }

      const decidee = await repo.decider(
        tenantId,
        validation.id,
        decision,
        session.user.id,
        session.user.email,
        motifDecision,
      );
      if (!decidee) {
        redirect(303, `/hote/cautions?mois=${encodeURIComponent(mois)}&validation=erreur`);
      }

      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action:
            decision === "approuvee"
              ? "caution.validation_approuvee"
              : "caution.validation_rejetee",
          cible: validation.cibleId,
          ref: validation.ref,
          payload: {
            validationId: validation.id,
            montantCentimes: validation.montantCentimes,
            demandeur: validation.demandeurEmail,
            motifDecision,
          },
        }),
      );
      redirect(
        303,
        `/hote/cautions?mois=${encodeURIComponent(mois)}&validation=${decision === "approuvee" ? "approuvee" : "rejetee"}`,
      );
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (!(error instanceof ErreurMetier)) {
        logErreur("cautions.decider-validation", error, {
          tenantId,
          validationId,
        });
      }
      redirect(303, `/hote/cautions?mois=${encodeURIComponent(mois)}&validation=erreur`);
    }
  },
} satisfies Actions;
