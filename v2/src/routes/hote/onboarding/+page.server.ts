import { isRedirect, redirect } from "@sveltejs/kit";
import { filtrerParPerimetre, exigerGestionLogement } from "@/domain/perimetre";
import { and, asc, eq, inArray } from "drizzle-orm";
import { conformiteAnnonce } from "@/domain/annonce";
import { joursDuMois } from "@/domain/calendrier";
import { construireChrono } from "@/domain/chrono-onboarding";
import { AUTOMATISATIONS_PAR_DEFAUT } from "@/domain/automatisations-defaut";
import { motifRefusPublication, peutPublierLogement } from "@/domain/logement";
import { withTenant } from "@/infrastructure/db/client";
import { DrizzleAnnoncesConformiteRepository } from "@/infrastructure/db/repositories/annonces-conformite-repository";
import { DrizzleAutomatisationsRepository } from "@/infrastructure/db/repositories/automatisations-repository";
import { DrizzleFluxIcsRepository } from "@/infrastructure/db/repositories/flux-ics-repository";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { DrizzleTarifRepository } from "@/infrastructure/db/repositories/tarif-repository";
import { DrizzleTenantRepository } from "@/infrastructure/db/repositories/tenant-repository";
import { auditLogs } from "@/infrastructure/db/schema";
import { traductionsAdministration } from "@/lib/i18n-administration";
import { formaterMessage as tf } from "@/lib/i18n/message";
import { logErreur } from "@/lib/logger";
import { perimetreDeSession } from "@/lib/server/perimetre";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import type { Actions, PageServerLoad } from "./$types";
import { langueRequete } from "@/lib/server/langue";

function texte(donnees: FormData, nom: string): string {
  return String(donnees.get(nom) ?? "");
}

export const load: PageServerLoad = async (event) => {
  const session = requireRole(event, ["admin", "hote"]);
  const tenantId = tenantIdDeSession(session);
  const langue = langueRequete(event);
  const t = traductionsAdministration(langue);
  const logements = (
    filtrerParPerimetre(
      await perimetreDeSession(session, tenantId),
      await new DrizzleLogementRepository().listerParTenant(tenantId),
    )
  ).filter((entree) => entree.statut !== "archive");
  const logement =
    logements.find(
      (entree) => entree.id === event.url.searchParams.get("logement"),
    ) ?? logements[0];
  const tenant = await new DrizzleTenantRepository().trouver(tenantId);
  const evenementsChrono = await withTenant(tenantId, (tx) =>
    tx
      .select({
        action: auditLogs.action,
        createdAt: auditLogs.createdAt,
        payload: auditLogs.payload,
      })
      .from(auditLogs)
      .where(
        and(
          eq(auditLogs.tenantId, tenantId),
          inArray(auditLogs.action, [
            "logement.creer",
            "logement.copro",
            "logement.publication",
            "reservation.test_creer",
          ]),
        ),
      )
      .orderBy(asc(auditLogs.createdAt)),
  );
  const chrono = construireChrono(
    tenant?.createdAt ?? new Date(),
    evenementsChrono,
  );

  if (!logement) {
    return {
      t,
      langue,
      logement: null,
      logements: [],
      etapes: [],
      faites: 0,
      pourcentage: 0,
      pret: false,
      peutPublier: false,
      motifRefusTexte: null,
      tenantSlug: tenant?.slug ?? "lcd",
      avancementTexte: "",
      progressionTexte: "",
      pretNoteTexte: "",
      chrono,
      copro: event.url.searchParams.get("copro"),
      publication: event.url.searchParams.get("publication"),
      pack: event.url.searchParams.get("pack"),
      erreur: event.url.searchParams.get("erreur"),
    };
  }

  const conformite =
    await new DrizzleAnnoncesConformiteRepository().trouverParLogement(
      tenantId,
      logement.id,
    );
  const resume = conformite ? conformiteAnnonce(conformite) : null;
  const mois = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
  })
    .format(new Date())
    .slice(0, 7);
  const jours = joursDuMois(mois);
  const premier = jours[0];
  const dernier = jours[jours.length - 1];
  const tarifs =
    premier && dernier
      ? await new DrizzleTarifRepository().listerParMois(
          tenantId,
          logement.id,
          premier,
          dernier,
        )
      : [];
  const flux = await new DrizzleFluxIcsRepository().listerParLogement(
    tenantId,
    logement.id,
  );

  const editeurOk = Boolean(tenant?.siren && tenant.adresse);
  const annonceOk = Boolean(
    resume?.conforme && conformite?.numeroEnregistrement,
  );
  const coproOk = logement.coproVerifiee;
  const prixOk = tarifs.length > 0;
  const icsOk = flux.length > 0;
  const publie = logement.publication === "publiee";
  const pret = editeurOk && annonceOk && coproOk && prixOk && publie;

  const etapes = [
    {
      code: "editeur",
      titre: t.oEtapeEditeurTitre,
      detail: t.oEtapeEditeurDetail,
      fait: editeurOk,
      lien: { href: "/hote/entite", label: t.oEtapeEditeurLien },
    },
    {
      code: "logement",
      titre: t.oEtapeLogementTitre,
      detail: t.oEtapeLogementDetail,
      fait: true,
      lien: { href: "/hote/logements", label: t.oEtapeLogementLien },
    },
    {
      code: "annonce",
      titre: t.oEtapeAnnonceTitre,
      detail: t.oEtapeAnnonceDetail,
      fait: annonceOk,
      lien: {
        href: `/hote/annonce?logement=${logement.id}`,
        label: t.oEtapeAnnonceLien,
      },
    },
    {
      code: "copro",
      titre: t.oEtapeCoproTitre,
      detail: t.oEtapeCoproDetail,
      fait: coproOk,
      lien: {
        href: `/hote/annonce?logement=${logement.id}#copro`,
        label: t.oEtapeCoproLien,
      },
    },
    {
      code: "prix",
      titre: t.oEtapePrixTitre,
      detail: t.oEtapePrixDetail,
      fait: prixOk,
      lien: {
        href: `/hote/prix?logement=${logement.id}&mois=${mois}`,
        label: t.oEtapePrixLien,
      },
    },
    {
      code: "ics",
      titre: t.oEtapeIcsTitre,
      detail: t.oEtapeIcsDetail,
      fait: icsOk,
      lien: {
        href: `/hote/planning?logement=${logement.id}`,
        label: t.oEtapeIcsLien,
      },
    },
    {
      code: "golive",
      titre: t.oEtapeGoliveTitre,
      detail: t.oEtapeGoliveDetail,
      fait: pret,
      lien: null,
    },
  ];

  const motifRefus = motifRefusPublication(logement);
  const motifRefusTexte =
    motifRefus === "ENREGISTREMENT_MANQUANT"
      ? t.verifierEnregistrementManquant
      : motifRefus === "ENREGISTREMENT_INVALIDE"
        ? t.verifierEnregistrementInvalide
        : null;

  const faites = etapes.filter((etape) => etape.fait).length;
  const pourcentage = Math.round((faites / etapes.length) * 100);

  return {
    t,
    langue,
    logement: {
      id: logement.id,
      nom: logement.nom,
      coproVerifiee: logement.coproVerifiee,
      publication: logement.publication,
      statut: logement.statut,
    },
    logements: logements.map((entree) => ({
      id: entree.id,
      nom: entree.nom,
    })),
    etapes,
    faites,
    pourcentage,
    pret,
    peutPublier: peutPublierLogement(logement),
    motifRefusTexte,
    tenantSlug: tenant?.slug ?? "lcd",
    // Les fonctions de `t` ne traversent pas la frontière serveur/client :
    // on pré-formate les phrases dynamiques pour que l'hydratation reste sûre.
    avancementTexte: tf(t.avancement, { nom: logement.nom }, langue),
    progressionTexte: tf(
      t.progression,
      {
        faites,
        total: etapes.length,
        pourcentage,
      },
      langue,
    ),
    pretNoteTexte: tf(t.pretNote, { slug: tenant?.slug ?? "lcd" }, langue),
    chrono,
    copro: event.url.searchParams.get("copro"),
    publication: event.url.searchParams.get("publication"),
    pack: event.url.searchParams.get("pack"),
    erreur: event.url.searchParams.get("erreur"),
  };
};

export const actions = {
  copro: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const logementId = texte(donnees, "logementId");
    const verifiee = donnees.get("coproVerifiee") === "on";

    try {
      exigerGestionLogement(
        await perimetreDeSession(session, tenantId),
        logementId,
      );
      const logement = await new DrizzleLogementRepository().definirCopro(
        tenantId,
        logementId,
        verifiee,
      );
      if (!logement) {
        redirect(
          303,
          `/hote/onboarding?logement=${encodeURIComponent(logementId)}&erreur=logement-introuvable`,
        );
      }
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.id,
          action: "logement.copro",
          cible: logementId,
          payload: { verifiee },
        }),
      );
    } catch (error) {
      if (isRedirect(error)) throw error;
      logErreur("onboarding.copro", error, { tenantId, logementId });
      redirect(
        303,
        `/hote/onboarding?logement=${encodeURIComponent(logementId)}&erreur=inattendu`,
      );
    }

    redirect(
      303,
      `/hote/onboarding?logement=${encodeURIComponent(logementId)}&copro=ok`,
    );
  },

  publication: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const logementId = texte(donnees, "logementId");
    const publication =
      donnees.get("publication") === "publiee" ? "publiee" : "brouillon";
    const depot = new DrizzleLogementRepository();

    try {
      exigerGestionLogement(
        await perimetreDeSession(session, tenantId),
        logementId,
      );
      const logement = await depot.trouverParId(tenantId, logementId);
      if (!logement) {
        redirect(
          303,
          `/hote/onboarding?logement=${encodeURIComponent(logementId)}&erreur=logement-introuvable`,
        );
      }
      if (publication === "publiee" && !peutPublierLogement(logement)) {
        redirect(
          303,
          `/hote/onboarding?logement=${encodeURIComponent(logementId)}&erreur=publication`,
        );
      }
      await depot.changerPublication(tenantId, logementId, publication);
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.id,
          action: "logement.publication",
          cible: logementId,
          payload: { publication },
        }),
      );
    } catch (error) {
      if (isRedirect(error)) throw error;
      logErreur("onboarding.publication", error, { tenantId, logementId });
      redirect(
        303,
        `/hote/onboarding?logement=${encodeURIComponent(logementId)}&erreur=inattendu`,
      );
    }

    redirect(
      303,
      `/hote/onboarding?logement=${encodeURIComponent(logementId)}&publication=ok`,
    );
  },

  /**
   * Pack de démarrage : installe les cinq messages de séjour par défaut
   * (J-7, J-1, arrivée, départ, J+1). Idempotent : un code déjà présent est
   * laissé tel quel, jamais écrasé.
   */
  pack: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const logementId = texte(donnees, "logementId");
    const depot = new DrizzleAutomatisationsRepository();
    let crees = 0;

    try {
      exigerGestionLogement(
        await perimetreDeSession(session, tenantId),
        logementId,
      );
      for (const defaut of AUTOMATISATIONS_PAR_DEFAUT) {
        if (await depot.trouverParCode(tenantId, defaut.code)) continue;
        await depot.creer({
          tenantId,
          ...defaut,
          actif: true,
          conditions: defaut.conditions ?? {},
        });
        crees += 1;
      }
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.id,
          action: "onboarding.pack_messages",
          cible: logementId,
          ref: String(crees),
          payload: { crees },
        }),
      );
    } catch (error) {
      if (isRedirect(error)) throw error;
      logErreur("onboarding.pack", error, { tenantId, logementId });
      redirect(
        303,
        `/hote/onboarding?logement=${encodeURIComponent(logementId)}&erreur=inattendu`,
      );
    }

    redirect(
      303,
      `/hote/onboarding?logement=${encodeURIComponent(logementId)}&pack=${crees}`,
    );
  },
} satisfies Actions;
