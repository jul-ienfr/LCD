import { fail } from "@sveltejs/kit";
import { CreerCanal } from "@/application/use-cases/creer-canal";
import { EnregistrerFluxIcs } from "@/application/use-cases/enregistrer-flux-ics";
import { ImporterIcs } from "@/application/use-cases/importer-ics";
import { ModifierCanal } from "@/application/use-cases/modifier-canal";
import { SupprimerCanal } from "@/application/use-cases/supprimer-canal";
import { SynchroniserFluxIcs } from "@/application/use-cases/synchroniser-flux-ics";
import { CATALOGUE_CANAUX, ficheCanal } from "@/domain/canal";
import { ficheFournisseur, libelleMode } from "@/domain/fournisseur";
import { ErreurMetier } from "@/domain/erreurs";
import { fluxEnRetard } from "@/domain/flux-ics";
import { creerRecuperateurIcs } from "@/infrastructure/adapters/recuperateur-ics";
import { withTenant } from "@/infrastructure/db/client";
import { DrizzleCanalRepository } from "@/infrastructure/db/repositories/canal-repository";
import { DrizzleFluxIcsRepository } from "@/infrastructure/db/repositories/flux-ics-repository";
import { DrizzleFournisseurRepository } from "@/infrastructure/db/repositories/fournisseur-repository";
import { DrizzleImportIcsRepository } from "@/infrastructure/db/repositories/import-ics-repository";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { auditLogs } from "@/infrastructure/db/schema";
import { filtrerParPerimetre, exigerGestionLogement } from "@/domain/perimetre";
import { creerTokenCalendrier } from "@/lib/calendrier-token";
import { centimesDepuisSaisie } from "@/lib/format";
import { env } from "@/lib/env";
import { traductionsCanaux } from "@/lib/i18n-canaux";
import { logErreur } from "@/lib/logger";
import { exigerConfirmation } from "@/lib/server/confirmation";
import { perimetreDeSession } from "@/lib/server/perimetre";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import type { Actions, PageServerLoad } from "./$types";
import { langueRequete } from "@/lib/server/langue";
import { formaterDateHeure } from "@/lib/i18n/formater";
import { formaterMessage as tf } from "@/lib/i18n/message";

function creerSynchroniseur(flux: DrizzleFluxIcsRepository) {
  return new SynchroniserFluxIcs(
    flux,
    creerRecuperateurIcs({ timeoutMs: env.ICS_SYNC_TIMEOUT_MS }),
    new ImporterIcs(new DrizzleImportIcsRepository()),
  );
}

/**
 * Prix du canal saisi en pourcentage (`regle`) ou en euros (`fixe`).
 * En base : points de base pour l'ajustement, centimes pour le prix fixe.
 */
function prixCanalDepuisFormulaire(donnees: FormData): {
  prixMode: string;
  prixValeur: number;
} {
  const prixMode =
    String(donnees.get("prixMode") ?? "regle") === "fixe" ? "fixe" : "regle";
  const brut = String(donnees.get("prixValeur") ?? "0").replace(",", ".");
  if (prixMode === "fixe") {
    return {
      prixMode,
      prixValeur: centimesDepuisSaisie(brut) ?? 0,
    };
  }
  const pourcentage = Number(brut);
  return {
    prixMode,
    prixValeur: Number.isFinite(pourcentage)
      ? Math.round(pourcentage * 100)
      : 0,
  };
}

function erreurAction(
  contexte: string,
  erreur: unknown,
  tenantId: string,
  logementId: string,
  t: ReturnType<typeof traductionsCanaux>,
) {
  if (erreur instanceof ErreurMetier) {
    return fail(400, { ok: false, message: erreur.message });
  }
  logErreur(contexte, erreur, { tenantId, logementId });
  return fail(500, {
    ok: false,
    message: t.msgErreurOperation,
  });
}

export const load: PageServerLoad = async (event) => {
  const session = requireRole(event, ["admin", "hote"]);
  const tenantId = tenantIdDeSession(session);
  const langue = langueRequete(event);
  const t = traductionsCanaux(langue);
  const perimetre = await perimetreDeSession(session, tenantId);
  const logements = filtrerParPerimetre(
    perimetre,
    await new DrizzleLogementRepository().listerParTenant(tenantId),
  );

  if (logements.length === 0) {
    return {
      t,
      langue,
      vide: true,
      logements: [],
      logement: null,
      canaux: [],
      catalogue: CATALOGUE_CANAUX,
      sante: null,
      fournisseur: null,
    };
  }

  const logement =
    logements.find((entree) => entree.id === event.url.searchParams.get("logement")) ??
    logements[0];
  if (!logement) throw new Error(t.aucunLogementDisponible);

  const canalRepo = new DrizzleCanalRepository();
  const fluxRepo = new DrizzleFluxIcsRepository();
  const [canaux, flux, affectation] = await Promise.all([
    canalRepo.lister(tenantId, logement.id),
    fluxRepo.listerParLogement(tenantId, logement.id),
    new DrizzleFournisseurRepository().trouverAffectation(
      tenantId,
      logement.id,
    ),
  ]);
  const ficheFournisseurActif = affectation
    ? ficheFournisseur(affectation.fournisseurCode)
    : null;
  const fournisseur = ficheFournisseurActif
    ? {
        code: ficheFournisseurActif.code,
        nom: ficheFournisseurActif.nom,
        mode: ficheFournisseurActif.mode,
        modeLibelle: libelleMode(ficheFournisseurActif.mode),
        externalPropertyId: affectation?.externalPropertyId ?? null,
        derniereSync: affectation?.derniereSync
          ? formaterDateHeure(affectation.derniereSync, langue, "short")
          : null,
        dernierStatut: affectation?.dernierStatut ?? null,
        dernierMessage: affectation?.dernierMessage ?? null,
      }
    : null;
  const fluxParCanal = new Map(
    flux
      .filter((entree) => entree.canalId !== null)
      .map((entree) => [entree.canalId as string, entree]),
  );
  const maintenant = new Date();

  const canauxVue = canaux.map((canal) => {
    const fiche = ficheCanal(canal.code);
    const fluxCanal = fluxParCanal.get(canal.id) ?? null;
    const token = creerTokenCalendrier({
      tenantId,
      logementId: logement.id,
      canalId: canal.id,
    });
    return {
      id: canal.id,
      code: canal.code,
      libelle: canal.libelle,
      externalListingId: canal.externalListingId,
      actif: canal.actif,
      exportActif: canal.exportActif,
      bufferJours: canal.bufferJours,
      prixMode: canal.prixMode,
      prixPct: canal.prixValeur / 100,
      prixEuros: canal.prixValeur / 100,
      notes: canal.notes,
      nomCatalogue: fiche?.nom ?? canal.code,
      api: fiche?.api ?? "non",
      aVerifier: fiche?.aVerifier ?? false,
      description: fiche?.description ?? "",
      flux: fluxCanal
        ? {
            id: fluxCanal.id,
            url: fluxCanal.url,
            actif: fluxCanal.actif,
            dernierStatut: fluxCanal.dernierStatut,
            dernierMessage: fluxCanal.dernierMessage,
            derniereSync: fluxCanal.derniereSync
              ? formaterDateHeure(fluxCanal.derniereSync, langue, "short")
              : null,
            prochainEssai: fluxCanal.prochainEssai
              ? formaterDateHeure(fluxCanal.prochainEssai, langue, "short")
              : t.desQuePossible,
            echecsConsecutifs: fluxCanal.echecsConsecutifs,
            intervalleMinutes: fluxCanal.intervalleMinutes,
            enRetard: fluxEnRetard(fluxCanal, maintenant),
          }
        : null,
      abonnement: `${event.url.origin}/api/calendrier/${logement.id}?t=${encodeURIComponent(token)}`,
    };
  });

  const imports = canauxVue.filter((canal) => canal.flux !== null);
  return {
    t,
    langue,
    vide: false,
    logements: logements.map((entree) => ({
      id: entree.id,
      nom: entree.nom,
      code: entree.code,
    })),
    logement: { id: logement.id, nom: logement.nom, code: logement.code },
    canaux: canauxVue,
    catalogue: CATALOGUE_CANAUX,
    fournisseur,
    sante: {
      total: canauxVue.length,
      exportsActifs: canauxVue.filter(
        (canal) => canal.actif && canal.exportActif,
      ).length,
      imports: imports.length,
      sansImport: canauxVue.length - imports.length,
      enErreur: imports.filter(
        (canal) => canal.flux?.dernierStatut === "erreur",
      ).length,
      enRetard: imports.filter((canal) => canal.flux?.enRetard).length,
    },
  };
};

export const actions = {
  creer: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const langue = langueRequete(event);
    const t = traductionsCanaux(langue);
    const donnees = await event.request.formData();
    const logementId = String(donnees.get("logementId") ?? "");
    const logement = logementId
      ? await new DrizzleLogementRepository().trouverParId(tenantId, logementId)
      : null;
    if (!logement) {
      return fail(400, { ok: false, message: t.msgLogementIntrouvable });
    }

    try {
      exigerGestionLogement(
        await perimetreDeSession(session, tenantId),
        logementId,
      );
      const canal = await new CreerCanal(
        new DrizzleCanalRepository(),
      ).executer({
        tenantId,
        logementId,
        code: String(donnees.get("code") ?? ""),
        libelle: String(donnees.get("libelle") ?? ""),
        externalListingId: String(donnees.get("externalListingId") ?? ""),
        bufferJours: Number(donnees.get("bufferJours") ?? 0),
        ...prixCanalDepuisFormulaire(donnees),
        exportActif: donnees.get("exportActif") === "on",
        notes: String(donnees.get("notes") ?? ""),
        url: String(donnees.get("url") ?? ""),
        intervalleMinutes: Number(
          donnees.get("intervalleMinutes") ?? env.ICS_SYNC_INTERVAL_MINUTES,
        ),
      });

      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "canal.creer",
          cible: canal.id,
          ref: canal.code,
          payload: {
            logementId,
            libelle: canal.libelle,
            bufferJours: canal.bufferJours,
            avecFlux: Boolean(donnees.get("url")),
          },
        }),
      );

      return {
        ok: true,
        message: tf(t.msgCanalAjoute, { nom: canal.libelle }, langue),
      };
    } catch (erreur) {
      return erreurAction(
        "planning.canaux.creer",
        erreur,
        tenantId,
        logementId,
        t,
      );
    }
  },

  modifier: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const langue = langueRequete(event);
    const t = traductionsCanaux(langue);
    const donnees = await event.request.formData();
    const logementId = String(donnees.get("logementId") ?? "");
    const canalId = String(donnees.get("canalId") ?? "");
    const repo = new DrizzleCanalRepository();
    const canal = canalId
      ? await repo.trouverParId(tenantId, canalId)
      : null;
    if (!canal || canal.logementId !== logementId) {
      return fail(400, { ok: false, message: t.msgCanalIntrouvable });
    }

    try {
      exigerGestionLogement(
        await perimetreDeSession(session, tenantId),
        logementId,
      );
      const modifie = await new ModifierCanal(repo).executer({
        tenantId,
        canalId,
        libelle: String(donnees.get("libelle") ?? ""),
        externalListingId: String(donnees.get("externalListingId") ?? ""),
        actif: donnees.get("actif") === "on",
        exportActif: donnees.get("exportActif") === "on",
        bufferJours: Number(donnees.get("bufferJours") ?? 0),
        ...prixCanalDepuisFormulaire(donnees),
        notes: String(donnees.get("notes") ?? ""),
      });

      const url = String(donnees.get("url") ?? "").trim();
      if (url) {
        await new EnregistrerFluxIcs(
          new DrizzleFluxIcsRepository(),
        ).executer({
          tenantId,
          logementId,
          canalId,
          libelle: modifie.libelle.slice(0, 60),
          url,
          intervalleMinutes: Number(
            donnees.get("intervalleMinutes") ??
              env.ICS_SYNC_INTERVAL_MINUTES,
          ),
        });
      }

      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "canal.modifier",
          cible: canalId,
          ref: modifie.code,
          payload: {
            logementId,
            libelle: modifie.libelle,
            actif: modifie.actif,
            exportActif: modifie.exportActif,
            bufferJours: modifie.bufferJours,
            urlModifiee: Boolean(url),
          },
        }),
      );

      return {
        ok: true,
        message: tf(t.msgCanalEnregistre, { nom: modifie.libelle }, langue),
      };
    } catch (erreur) {
      return erreurAction(
        "planning.canaux.modifier",
        erreur,
        tenantId,
        logementId,
        t,
      );
    }
  },

  supprimer: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const langue = langueRequete(event);
    const t = traductionsCanaux(langue);
    const donnees = await event.request.formData();
    const logementId = String(donnees.get("logementId") ?? "");
    const canalId = String(donnees.get("canalId") ?? "");
    const repo = new DrizzleCanalRepository();
    const canal = canalId ? await repo.trouverParId(tenantId, canalId) : null;
    if (!canal || canal.logementId !== logementId) {
      return fail(400, { ok: false, message: t.msgCanalIntrouvable });
    }

    // Deux étapes (FR-039) : sans `confirmation`, rien n'est supprimé.
    exigerConfirmation(donnees, {
      action: "supprimer",
      retour: `/hote/planning/canaux?logement=${encodeURIComponent(logementId)}`,
      cible: canalId,
    });

    try {
      exigerGestionLogement(
        await perimetreDeSession(session, tenantId),
        logementId,
      );
      await new SupprimerCanal(repo).executer(tenantId, canalId);
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "canal.supprimer",
          cible: canalId,
          ref: canal.code,
          payload: { logementId, libelle: canal.libelle },
        }),
      );
      return {
        ok: true,
        message: tf(t.msgCanalSupprime, { nom: canal.libelle }, langue),
      };
    } catch (erreur) {
      return erreurAction(
        "planning.canaux.supprimer",
        erreur,
        tenantId,
        logementId,
        t,
      );
    }
  },

  synchroniser: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const langue = langueRequete(event);
    const t = traductionsCanaux(langue);
    const donnees = await event.request.formData();
    const logementId = String(donnees.get("logementId") ?? "");
    const canalId = String(donnees.get("canalId") ?? "");
    const canal = canalId
      ? await new DrizzleCanalRepository().trouverParId(tenantId, canalId)
      : null;
    if (!canal || canal.logementId !== logementId) {
      return fail(400, { ok: false, message: t.msgCanalIntrouvable });
    }

    const flux = (await new DrizzleFluxIcsRepository().listerParLogement(
      tenantId,
      logementId,
    )).find((entree) => entree.canalId === canalId);
    if (!flux) {
      return fail(400, {
        ok: false,
        message: t.msgSansFluxSync,
      });
    }

    try {
      exigerGestionLogement(
        await perimetreDeSession(session, tenantId),
        logementId,
      );
      const resultat = await creerSynchroniseur(
        new DrizzleFluxIcsRepository(),
      ).executer({ tenantId, fluxId: flux.id, force: true });

      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "flux_ics.sync",
          cible: flux.id,
          ref: canal.code,
          payload: {
            canalId,
            nonModifie: resultat.nonModifie,
            crees: resultat.crees,
            misAJour: resultat.misAJour,
            conflits: resultat.conflits,
          },
        }),
      );

      return {
        ok: true,
        message: resultat.message || t.msgSyncTerminee,
      };
    } catch (erreur) {
      return erreurAction(
        "planning.canaux.synchroniser",
        erreur,
        tenantId,
        logementId,
        t,
      );
    }
  },

  supprimerFlux: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const langue = langueRequete(event);
    const t = traductionsCanaux(langue);
    const donnees = await event.request.formData();
    const logementId = String(donnees.get("logementId") ?? "");
    const canalId = String(donnees.get("canalId") ?? "");
    const canal = canalId
      ? await new DrizzleCanalRepository().trouverParId(tenantId, canalId)
      : null;
    if (!canal || canal.logementId !== logementId) {
      return fail(400, { ok: false, message: t.msgCanalIntrouvable });
    }

    const flux = (await new DrizzleFluxIcsRepository().listerParLogement(
      tenantId,
      logementId,
    )).find((entree) => entree.canalId === canalId);
    if (!flux) {
      return fail(400, {
        ok: false,
        message: t.msgSansFluxRetirer,
      });
    }

    // Deux étapes (FR-039) : sans `confirmation`, le flux est conservé.
    exigerConfirmation(donnees, {
      action: "supprimerFlux",
      retour: `/hote/planning/canaux?logement=${encodeURIComponent(logementId)}`,
      cible: canalId,
    });

    try {
      exigerGestionLogement(
        await perimetreDeSession(session, tenantId),
        logementId,
      );
      await new DrizzleFluxIcsRepository().supprimer(tenantId, flux.id);
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "flux_ics.supprimer",
          cible: flux.id,
          ref: canal.code,
          payload: { canalId, logementId },
        }),
      );
      return {
        ok: true,
        message: t.msgFluxRetire,
      };
    } catch (erreur) {
      return erreurAction(
        "planning.canaux.supprimer_flux",
        erreur,
        tenantId,
        logementId,
        t,
      );
    }
  },
} satisfies Actions;
