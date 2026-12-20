import { fail, isRedirect, redirect } from "@sveltejs/kit";
import { CreerReservation } from "@/application/use-cases/creer-reservation";
import { DeplacerReservation } from "@/application/use-cases/deplacer-reservation";
import {
  ajouterJours,
  decalerMois,
  grilleMois,
  joursDuMois,
  moisCourant,
  moisValide,
} from "@/domain/calendrier";
import { ErreurMetier } from "@/domain/erreurs";
import {
  exigerBlocageAutorise,
  peutPoserBlocage,
  peutRetirerBlocage,
} from "@/domain/ha/blocage";
import { nuitsSejour } from "@/domain/planning";
import {
  exigerGestionLogement,
  exigerPorteeTenant,
  filtrerParPerimetre,
} from "@/domain/perimetre";
import { construireVueMultiBiens } from "@/domain/planning-vue";
import { withTenant } from "@/infrastructure/db/client";
import { DrizzleBlocageRepository } from "@/infrastructure/db/repositories/blocage-repository";
import {
  demandeurDe,
  perimetreBlocage,
  tracerBlocage,
} from "@/lib/server/blocage-acces";
import { DrizzleAccesSerrureRepository } from "@/infrastructure/db/repositories/guides-repository";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { DrizzleReservationRepository } from "@/infrastructure/db/repositories/reservation-repository";
import { DrizzleTenantRepository } from "@/infrastructure/db/repositories/tenant-repository";
import { DrizzleZoneRepository } from "@/infrastructure/db/repositories/zone-repository";
import { auditLogs } from "@/infrastructure/db/schema";
import { emettreEvenement } from "@/lib/evenements";
import { centimesDepuisSaisie, formaterEuros } from "@/lib/format";
import { traductionsPlanning } from "@/lib/i18n-planning";
import { logErreur } from "@/lib/logger";
import { planifierSyncFournisseur } from "@/lib/server/fournisseur-outbox";
import { perimetreDeSession } from "@/lib/server/perimetre";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import {
  creerTokenVoyageur,
  tokenVoyageurExpireDansJours,
} from "@/lib/voyageur-token";
import type { Actions, PageServerLoad } from "./$types";
import { langueRequete } from "@/lib/server/langue";
import { traductionsZones } from "@/lib/i18n-zones";
import { traductionsStatuts } from "@/lib/i18n-statuts";
import { formaterAvecOptions } from "@/lib/i18n/formater";

export const load: PageServerLoad = async (event) => {
  const langue = langueRequete(event);

  const tz = traductionsZones(langue);
  const statuts = traductionsStatuts(langue);
  const session = requireRole(event, ["admin", "hote"]);
  const tenantId = tenantIdDeSession(session);
  const params = event.url.searchParams;
  const moisDemande = params.get("mois");
  const mois = moisDemande && moisValide(moisDemande) ? moisDemande : moisCourant();
  const t = traductionsPlanning(langue);
  const moisLabel = formaterAvecOptions(new Date(`${mois}-01T12:00:00Z`), langue, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const cree = params.get("cree");
  const creation = cree
    ? {
        ref: cree,
        debut: params.get("debut") ?? "",
        fin: params.get("fin") ?? "",
      }
    : null;
  const vue = params.get("vue") === "multi" ? "multi" : "simple";
  const deplacement = params.get("deplace");

  const logementsBruts = filtrerParPerimetre(
    await perimetreDeSession(session, tenantId),
    await new DrizzleLogementRepository().listerParTenant(tenantId),
  );

  // FR-051 : filtre par zone opérationnelle.
  const zones = await new DrizzleZoneRepository().lister(tenantId);
  const zoneDemandee = params.get("zone") ?? "";
  const zone = zones.some((entree) => entree.id === zoneDemandee)
    ? zoneDemandee
    : "";
  let logements = logementsBruts;
  if (zone) {
    const affectations = await new DrizzleLogementRepository().listerZones(
      tenantId,
    );
    const ids = new Set(
      affectations
        .filter((affectation) => affectation.zoneId === zone)
        .map((affectation) => affectation.id),
    );
    logements = logementsBruts.filter((entree) => ids.has(entree.id));
  }

  const tenant = await new DrizzleTenantRepository().trouver(tenantId);
  const stopVentes = {
    actif: tenant?.ventesSuspendues ?? false,
    motif: tenant?.ventesSuspenduesMotif ?? null,
    depuis: tenant?.ventesSuspenduesLe?.toISOString().slice(0, 10) ?? null,
  };
  if (logements.length === 0) {
    return { tz, statuts,
      langue,
      t,
      vide: true,
      tenantId,
      stopVentes,
      ventes: params.get("ventes"),
      mois,
      moisLabel,
      zones: zones.map((entree) => ({ id: entree.id, nom: entree.nom })),
      zone,
      logements: [],
      logement: null,
      grille: [],
      reservations: [],
      blocages: [],
      aujourdHui: new Date().toISOString().slice(0, 10),
      debutDefaut: "",
      finDefaut: "",
      moisPrecedent: decalerMois(mois, -1),
      moisSuivant: decalerMois(mois, 1),
      creation,
      vue,
      deplacement,
      multi: [],
    };
  }

  const logement =
    logements.find((entree) => entree.id === params.get("logement")) ?? logements[0];
  if (!logement) throw new Error(t.aucunLogementDisponible);

  const jours = joursDuMois(mois);
  const premier = jours[0];
  const dernier = jours[jours.length - 1];
  if (!premier || !dernier) throw new Error(t.moisVide);

  const toutes = await new DrizzleReservationRepository().listerParMois(
    tenantId,
    premier,
    dernier,
  );
  const reservations = toutes.filter(
    (reservation) => reservation.logementId === logement.id,
  );
  const tousBlocages = await new DrizzleBlocageRepository().listerParMois(
    tenantId,
    premier,
    dernier,
  );
  const blocages = tousBlocages.filter(
    (blocage) => blocage.logementId === logement.id,
  );

  const aujourdHui = new Date().toISOString().slice(0, 10);
  const debutDefaut = mois === aujourdHui.slice(0, 7) ? aujourdHui : premier;
  const finDefaut = ajouterJours(debutDefaut, 2);
  const multi = construireVueMultiBiens(
    mois,
    logements.map((entree) => ({
      id: entree.id,
      nom: entree.nom,
      code: entree.code,
    })),
    toutes,
    tousBlocages,
  );

  return { tz, statuts,
    langue,
    t,
    vide: false,
    tenantId,
    stopVentes,
    ventes: params.get("ventes"),
    mois,
    moisLabel,
    zones: zones.map((entree) => ({ id: entree.id, nom: entree.nom })),
    zone,
    logements: logements.map((entree) => ({
      id: entree.id,
      nom: entree.nom,
      code: entree.code,
    })),
    logement: { id: logement.id, nom: logement.nom, code: logement.code },
    grille: grilleMois(mois),
    reservations: reservations.map((reservation) => {
      const token = creerTokenVoyageur({
        tenantId,
        logementId: reservation.logementId,
        reservationId: reservation.id,
        exp: tokenVoyageurExpireDansJours(reservation.fin),
      });
      return {
        id: reservation.id,
        ref: reservation.ref,
        clientNom: reservation.clientNom ?? null,
        debut: reservation.debut,
        fin: reservation.fin,
        statut: reservation.statut,
        voyageurs: reservation.voyageurs,
        nuits: nuitsSejour(reservation.debut, reservation.fin),
        montant: formaterEuros(reservation.montantCentimes),
        lienVoyageur: `/voyageur?t=${encodeURIComponent(token)}`,
        lienContrat: `/contrat/${encodeURIComponent(token)}`,
      };
    }),
    blocages: blocages.map((blocage) => ({
      id: blocage.id,
      debut: blocage.debut,
      fin: blocage.fin,
      motif: blocage.motif ?? null,
      // `source` et `acteurId` ne sont pas décoratifs : l'écran n'affiche le
      // bouton « retirer » que sur un blocage manuel, et le domaine refusera
      // de toute façon un blocage venu d'une plateforme.
      source: blocage.source,
      acteurId: blocage.acteurId ?? null,
    })),
    peutGererBlocages: true,
    aujourdHui,
    debutDefaut,
    finDefaut,
    moisPrecedent: decalerMois(mois, -1),
    moisSuivant: decalerMois(mois, 1),
    creation,
    vue,
    deplacement,
    multi,
  };
};

export const actions = {
  basculerVentes: async (event) => {
    const t = traductionsPlanning(langueRequete(event));
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const suspendre = String(donnees.get("suspendre") ?? "") === "oui";
    const motif = String(donnees.get("motif") ?? "").trim().slice(0, 300);
    const mois = String(donnees.get("mois") ?? "");
    const logementId = String(donnees.get("logementId") ?? "");

    try {
      // Suspendre les ventes agit sur tout le parc : réservé aux comptes qui
      // le gèrent en entier.
      exigerPorteeTenant(
        await perimetreDeSession(session, tenantId),
        t.ventesReserveesParc,
      );
      const tenant = await new DrizzleTenantRepository().suspendreVentes(
        tenantId,
        suspendre,
        suspendre ? motif || t.motifArretManuel : null,
      );
      if (!tenant) {
        return fail(404, { ok: false, message: t.espaceIntrouvable });
      }
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: suspendre ? "tenant.ventes_suspendues" : "tenant.ventes_reprises",
          cible: tenantId,
          payload: {
            motif: tenant.ventesSuspenduesMotif,
            depuis: tenant.ventesSuspenduesLe?.toISOString() ?? null,
          },
        }),
      );
      const logements = await new DrizzleLogementRepository().listerParTenant(
        tenantId,
      );
      for (const logement of logements) {
        planifierSyncFournisseur(tenantId, logement.id);
      }
      const query = new URLSearchParams();
      if (moisValide(mois)) query.set("mois", mois);
      if (logementId) query.set("logement", logementId);
      query.set("ventes", suspendre ? "stop" : "reprise");
      redirect(303, `/hote/planning?${query.toString()}`);
    } catch (error) {
      if (isRedirect(error)) throw error;
      logErreur("planning.basculer-ventes", error, { tenantId, suspendre });
      return fail(500, {
        ok: false,
        message: t.etatCommercialImpossible,
      });
    }
  },

  creer: async (event) => {
    const t = traductionsPlanning(langueRequete(event));
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const logementId = String(donnees.get("logementId") ?? "");
    const ref = String(donnees.get("ref") ?? "");
    const clientNom = String(donnees.get("clientNom") ?? "");
    const voyageurs = Number(donnees.get("voyageurs") ?? 1);
    const debut = String(donnees.get("debut") ?? "");
    const fin = String(donnees.get("fin") ?? "");
    const montantCentimes = centimesDepuisSaisie(
      String(donnees.get("montantEuros") ?? "0"),
    );

    if (montantCentimes === null) {
      return fail(400, { ok: false, message: t.montantInvalide });
    }

    try {
      exigerGestionLogement(
        await perimetreDeSession(session, tenantId),
        logementId,
      );
      const logement = await new DrizzleLogementRepository().trouverParId(
        tenantId,
        logementId,
      );
      if (!logement) {
        return fail(400, { ok: false, message: t.logementIntrouvableTenant });
      }

      const reservation = await new CreerReservation(
        new DrizzleReservationRepository(),
        new DrizzleBlocageRepository(),
      ).executer({
        tenantId,
        logementId,
        ref,
        clientNom,
        voyageurs,
        debut,
        fin,
        montantCentimes,
        // Une réservation saisie au planning est une réservation réelle de
        // l'hôte, pas un brouillon : elle compte dans le CA et les relevés.
        statut: "confirmee",
      });

      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "reservation.creer",
          cible: reservation.id,
          ref: reservation.ref,
          payload: {
            logementId,
            debut: reservation.debut,
            fin: reservation.fin,
            montantCentimes: reservation.montantCentimes,
          },
        }),
      );

      await emettreEvenement(tenantId, "reservation.created", {
        reservationId: reservation.id,
        ref: reservation.ref,
        logementId,
        debut: reservation.debut,
        fin: reservation.fin,
        montantCentimes: reservation.montantCentimes,
      });
      planifierSyncFournisseur(tenantId, logementId);

      redirect(
        303,
        `/hote/planning?mois=${reservation.debut.slice(0, 7)}&logement=${logementId}&cree=${encodeURIComponent(reservation.ref)}&debut=${reservation.debut}&fin=${reservation.fin}`,
      );
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (error instanceof ErreurMetier) {
        return fail(400, { ok: false, message: error.message });
      }
      logErreur("planning.creer", error, { tenantId, logementId, ref });
      return fail(500, { ok: false, message: t.erreurInattendue });
    }
  },

  // FR-057 — glisser-déposer (ou formulaire sans JavaScript) d'un séjour.
  deplacer: async (event) => {
    const t = traductionsPlanning(langueRequete(event));
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const reservationId = String(donnees.get("reservationId") ?? "");
    const nouveauDebut = String(donnees.get("debut") ?? "");
    const vue = String(donnees.get("vue") ?? "") === "multi" ? "multi" : "simple";

    try {
      // Un séjour ne se déplace que si les deux logements (source et cible
      // éventuelle) sont dans le périmètre ; le domaine refuse le reste.
      const perimetre = await perimetreDeSession(session, tenantId);
      const avant = await new DrizzleReservationRepository().trouverParId(
        tenantId,
        reservationId,
      );
      if (avant) exigerGestionLogement(perimetre, avant.logementId);
      // Le déplacement révoque les accès serrure portant les anciennes dates
      // (spec 008, FR-009) : on lui passe le dépôt et l'acteur.
      const { reservation: deplacee } = await new DeplacerReservation(
        new DrizzleReservationRepository(),
        new DrizzleBlocageRepository(),
        new DrizzleAccesSerrureRepository(),
      ).executer({
        tenantId,
        reservationId,
        nouveauDebut,
        acteur: session.user.email,
      });
      exigerGestionLogement(perimetre, deplacee.logementId);

      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "reservation.deplacer",
          cible: deplacee.id,
          ref: deplacee.ref,
          payload: {
            logementId: deplacee.logementId,
            debut: deplacee.debut,
            fin: deplacee.fin,
          },
        }),
      );
      planifierSyncFournisseur(tenantId, deplacee.logementId);

      const query = new URLSearchParams();
      query.set("mois", deplacee.debut.slice(0, 7));
      query.set("logement", deplacee.logementId);
      query.set("deplace", deplacee.ref);
      if (vue === "multi") query.set("vue", "multi");
      redirect(303, `/hote/planning?${query.toString()}`);
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (error instanceof ErreurMetier) {
        return fail(400, { ok: false, message: error.message });
      }
      logErreur("planning.deplacer", error, { tenantId, reservationId });
      return fail(500, {
        ok: false,
        message: t.deplacementImpossible,
      });
    }
  },
  poserBlocage: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const logementId = String(donnees.get("logementId") ?? "").trim();
    const debut = String(donnees.get("debut") ?? "").trim();
    const fin = String(donnees.get("fin") ?? "").trim();
    const motif = String(donnees.get("motif") ?? "").trim();

    if (!/^\d{4}-\d{2}-\d{2}$/.test(debut) || !/^\d{4}-\d{2}-\d{2}$/.test(fin)) {
      return fail(400, { ok: false, message: "blocageDatesInvalides" });
    }
    // `fin` est exclusive : une même date ne bloque rien.
    if (fin <= debut) {
      return fail(400, { ok: false, message: "blocageDatesInvalides" });
    }

    const perimetre = await perimetreBlocage(session, tenantId);
    if (!perimetre) return fail(403, { ok: false, message: "blocageHorsPerimetre" });
    if (!peutPoserBlocage(demandeurDe(perimetre), logementId).autorise) {
      return fail(403, { ok: false, message: "blocageHorsPerimetre" });
    }

    try {
      const depot = new DrizzleBlocageRepository();
      if (await depot.chevauche(tenantId, logementId, debut, fin)) {
        return fail(409, { ok: false, message: "blocageChevauche" });
      }
      const { blocage } = await depot.creer({
        tenantId,
        logementId,
        ref: `manuel-${logementId}-${debut}-${fin}-${Date.now()}`,
        debut,
        fin,
        source: "manuel",
        motif: motif || null,
        acteurId: perimetre.acteur,
      });
      await tracerBlocage({
        tenantId,
        acteur: perimetre.acteur,
        action: "blocage.poser",
        blocageId: blocage.id,
        logementId,
        payload: { debut, fin, motif: blocage.motif, ecran: "planning" },
      });
      return { ok: true, message: "blocagePose" };
    } catch (error) {
      logErreur("planning.poserBlocage", error, { tenantId, logementId });
      return fail(500, { ok: false, message: "blocageImpossible" });
    }
  },

  retirerBlocage: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const blocageId = String(donnees.get("blocageId") ?? "").trim();

    const perimetre = await perimetreBlocage(session, tenantId);
    if (!perimetre) return fail(403, { ok: false, message: "blocageHorsPerimetre" });

    try {
      const depot = new DrizzleBlocageRepository();
      const blocage = await depot.trouverParId(tenantId, blocageId);
      if (!blocage) return { ok: true, message: "blocageRetire" };

      exigerBlocageAutorise(
        peutRetirerBlocage(demandeurDe(perimetre), {
          logementId: blocage.logementId,
          source: blocage.source,
          acteurId: blocage.acteurId ?? null,
        }),
      );
      await depot.supprimer(tenantId, blocageId);
      await tracerBlocage({
        tenantId,
        acteur: perimetre.acteur,
        action: "blocage.retirer",
        blocageId,
        logementId: blocage.logementId,
        payload: { source: blocage.source, ecran: "planning" },
      });
      return { ok: true, message: "blocageRetire" };
    } catch (error) {
      if (error instanceof ErreurMetier && error.code === "BLOCAGE_OTA") {
        // Une plateforme gère ce blocage : l'effacer ici le ferait revenir au
        // prochain import, pendant que l'OTA croit le logement occupé.
        return fail(409, { ok: false, message: "blocageOta" });
      }
      if (error instanceof ErreurMetier) {
        return fail(403, { ok: false, message: "blocageHorsPerimetre" });
      }
      logErreur("planning.retirerBlocage", error, { tenantId, blocageId });
      return fail(500, { ok: false, message: "blocageImpossible" });
    }
  },
} satisfies Actions;
