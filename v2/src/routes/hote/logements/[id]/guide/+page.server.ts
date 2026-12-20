/**
 * T603 — Éditeur de guide structuré pour un logement.
 *
 * Écran staff HTML-first : formulaire natif par section et par langue.
 * Actions serveur : enregistrer un contenu, supprimer un contenu,
 * changer la langue par défaut du guide.
 */
import { error, fail } from "@sveltejs/kit";
import { and, eq } from "drizzle-orm";
import {
  LANGUES_GUIDE,
  LONGUEUR_MAX_CORPS,
  LONGUEUR_MAX_TITRE,
  ORDRE_SECTIONS_GUIDE,
  creerLienGuide,
  langueGuideValide,
  sectionGuideValide,
} from "@/domain/guide-voyageur";
import { ajouterJours } from "@/domain/calendrier";
import { langueInfo } from "@/domain/langue";
import { withTenant } from "@/infrastructure/db/client";
import { DrizzleGuideContenusRepository } from "@/infrastructure/db/repositories/guides-repository";
import { DrizzleRecommandationsGuideRepository } from "@/infrastructure/db/repositories/recommandations-guide-repository";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { DrizzleReservationRepository } from "@/infrastructure/db/repositories/reservation-repository";
import { auditLogs, logements } from "@/infrastructure/db/schema";
import {
  CATEGORIES_LIEU,
  categorieLieuValide,
  nomLieuValide,
  urlLieuValide,
} from "@/domain/recommandation-guide";
import { exigerGestionLogement, peutVoirLogement } from "@/domain/perimetre";
import { jourParis } from "@/lib/date-paris";
import { env } from "@/lib/env";
import { logErreur } from "@/lib/logger";
import { exigerConfirmation } from "@/lib/server/confirmation";
import { perimetreDeSession } from "@/lib/server/perimetre";
import { qrCodeDataUrl } from "@/lib/server/qr-code";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import type { Actions, PageServerLoad } from "./$types";
import { langueRequete } from "@/lib/server/langue";
import { formaterMessage as tf } from "@/lib/i18n/message";
import {
  traductionsGuideEditeur,
  type TraductionsGuideEditeur,
} from "@/lib/i18n-guide-editeur";

const libelleLangue = (code: string): string => langueInfo(code).nom;

type ErreurGuide = { ok: false; message: string };

function echecGuide(
  langue: string,
  t: TraductionsGuideEditeur,
  cle: keyof TraductionsGuideEditeur,
  params?: Record<string, string>,
  statut = 400,
): { status: number; data: ErreurGuide } {
  const modele = t[cle];
  const message =
    typeof modele === "string"
      ? params
        ? tf(modele, params, langue)
        : modele
      : t.erreurParametres;
  return fail(statut, { ok: false, message });
}

export const load: PageServerLoad = async (event) => {
  const langue = langueRequete(event);
  const t = traductionsGuideEditeur(langue);
  const session = requireRole(event, ["admin", "hote"]);
  const tenantId = tenantIdDeSession(session);
  if (!peutVoirLogement(await perimetreDeSession(session, tenantId), event.params.id)) {
    error(404, t.erreurLogementIntrouvable);
  }
  const logement = await new DrizzleLogementRepository().trouverParId(
    tenantId,
    event.params.id,
  );
  if (!logement) error(404, t.erreurLogementIntrouvable);

  const langueParam = event.url.searchParams.get("langue");
  const langueActive =
    langueParam && langueGuideValide(langueParam)
      ? langueParam
      : (logement.guideLangueDefaut ?? "fr");

  const contenus = await new DrizzleGuideContenusRepository().listerParLogement(
    tenantId,
    logement.id,
  );
  const lieux = await new DrizzleRecommandationsGuideRepository().listerParLogement(
    tenantId,
    logement.id,
  );

  // Organiser les contenus par section pour la langue active
  const sections = ORDRE_SECTIONS_GUIDE.map((section) => {
    const contenu = contenus.find(
      (c) => c.section === section && c.langue === langueActive,
    );
    return {
      section,
      libelle: t.sections[section] ?? section,
      titre: contenu?.titre ?? "",
      corps: contenu?.corps ?? "",
      existe: !!contenu,
    };
  });

  // Langues qui ont au moins un contenu
  const languesAvecContenu = new Set(contenus.map((c) => c.langue));

  // QR du guide : un lien signé par séjour, imprimable et scannable à l'arrivée.
  const aujourdHui = jourParis();
  const prochainsSejours = (
    await new DrizzleReservationRepository().listerParMois(
      tenantId,
      aujourdHui,
      ajouterJours(aujourdHui, 365),
    )
  )
    .filter(
      (reservation) =>
        reservation.logementId === logement.id &&
        reservation.statut !== "annulee" &&
        reservation.fin >= aujourdHui,
    )
    .sort((a, b) => a.debut.localeCompare(b.debut));
  const reservationQr =
    prochainsSejours.find(
      (reservation) =>
        reservation.id === event.url.searchParams.get("reservation"),
    ) ?? prochainsSejours[0] ?? null;
  const guideUrl =
    reservationQr && env.BETTER_AUTH_SECRET
      ? `${event.url.origin}/guide/${creerLienGuide(env.BETTER_AUTH_SECRET, {
          tenantId,
          logementId: logement.id,
          reservationId: reservationQr.id,
        })}`
      : null;
  const qrDataUrl = guideUrl ? await qrCodeDataUrl(guideUrl) : null;

  return {
    langue,
    t,
    logement: {
      id: logement.id,
      code: logement.code,
      nom: logement.nom,
    },
    langueActive,
    langueDefaut: logement.guideLangueDefaut ?? "fr",
    sections,
    langues: LANGUES_GUIDE.map((l) => ({
      code: l,
      libelle: libelleLangue(l),
      aContenu: languesAvecContenu.has(l),
    })),
    sejours: prochainsSejours.slice(0, 12).map((reservation) => ({
      id: reservation.id,
      ref: reservation.ref,
      debut: reservation.debut,
      fin: reservation.fin,
    })),
    reservationQr: reservationQr?.id ?? null,
    guideUrl,
    qrDataUrl,
    lieux: lieux.map((lieu) => ({
      id: lieu.id,
      nom: lieu.nom,
      categorie: lieu.categorie,
      adresse: lieu.adresse,
      url: lieu.url,
      description: lieu.description,
      visibleGuide: lieu.visibleGuide,
      ordre: lieu.ordre,
    })),
    categoriesLieu: CATEGORIES_LIEU.map((code) => ({
      code,
      libelle: (t.categories as Record<string, string>)[code] ?? code,
    })),
  };
};

export const actions = {
  enregistrer: async (event) => {
    const langue = langueRequete(event);
    const t = traductionsGuideEditeur(langue);
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const logementId = String(donnees.get("logementId") ?? "");
    const section = String(donnees.get("section") ?? "");
    const langueGuide = String(donnees.get("langue") ?? "");
    const titre = String(donnees.get("titre") ?? "").trim();
    const corps = String(donnees.get("corps") ?? "").trim();

    if (!sectionGuideValide(section)) {
      return echecGuide(langue, t, "erreurSection");
    }
    if (!langueGuideValide(langueGuide)) {
      return echecGuide(langue, t, "erreurLangue");
    }

    exigerGestionLogement(
      await perimetreDeSession(session, tenantId),
      logementId,
    );

    if (!titre) {
      return echecGuide(langue, t, "erreurTitreRequis");
    }
    if (titre.length > LONGUEUR_MAX_TITRE) {
      return echecGuide(langue, t, "erreurTitreLong", {
        n: String(LONGUEUR_MAX_TITRE),
      });
    }
    if (!corps) {
      return echecGuide(langue, t, "erreurCorpsRequis");
    }
    if (corps.length > LONGUEUR_MAX_CORPS) {
      return echecGuide(langue, t, "erreurCorpsLong", {
        n: String(LONGUEUR_MAX_CORPS),
      });
    }

    try {
      await new DrizzleGuideContenusRepository().enregistrer(tenantId, {
        logementId,
        section,
        langue: langueGuide,
        titre,
        corps,
      });

      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "guide.section",
          cible: logementId,
          ref: `${section}:${langueGuide}`,
          payload: {},
        }),
      );

      return {
        ok: true,
        message: tf(
          t.okSection,
          { section: t.sections[section] ?? section, langue: libelleLangue(langueGuide) },
          langue,
        ),
      };
    } catch (erreur) {
      logErreur("guide.enregistrer", erreur, { tenantId, logementId, section, langue: langueGuide });
      return echecGuide(langue, t, "erreurInattendue", undefined, 500);
    }
  },

  supprimer: async (event) => {
    const langue = langueRequete(event);
    const t = traductionsGuideEditeur(langue);
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const logementId = String(donnees.get("logementId") ?? "");
    const section = String(donnees.get("section") ?? "");
    const langueGuide = String(donnees.get("langue") ?? "");

    if (!sectionGuideValide(section) || !langueGuideValide(langueGuide)) {
      return echecGuide(langue, t, "erreurParametres");
    }

    exigerGestionLogement(
      await perimetreDeSession(session, tenantId),
      logementId,
    );

    // Deux étapes (FR-039) : sans `confirmation`, rien n'est supprimé.
    exigerConfirmation(donnees, {
      action: "supprimer",
      retour: `/hote/logements/${encodeURIComponent(logementId)}/guide?langue=${encodeURIComponent(langueGuide)}`,
      cible: `${section}:${langueGuide}`,
    });

    try {
      await new DrizzleGuideContenusRepository().supprimer(
        tenantId,
        logementId,
        section,
        langueGuide,
      );

      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "guide.supprimer",
          cible: logementId,
          ref: `${section}:${langueGuide}`,
          payload: {},
        }),
      );

      return {
        ok: true,
        message: tf(
          t.okSupprime,
          { section: t.sections[section] ?? section, langue: libelleLangue(langueGuide) },
          langue,
        ),
      };
    } catch (erreur) {
      logErreur("guide.supprimer", erreur, { tenantId, logementId, section, langue: langueGuide });
      return echecGuide(langue, t, "erreurInattendue", undefined, 500);
    }
  },

  langueDefaut: async (event) => {
    const langue = langueRequete(event);
    const t = traductionsGuideEditeur(langue);
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const logementId = String(donnees.get("logementId") ?? "");
    const langueGuide = String(donnees.get("langueDefaut") ?? "");

    if (!langueGuideValide(langueGuide)) {
      return echecGuide(langue, t, "erreurLangue");
    }

    exigerGestionLogement(
      await perimetreDeSession(session, tenantId),
      logementId,
    );

    try {
      await withTenant(tenantId, async (tx) => {
        await tx
          .update(logements)
          .set({ guideLangueDefaut: langueGuide, updatedAt: new Date() })
          .where(and(eq(logements.tenantId, tenantId), eq(logements.id, logementId)));
      });

      return {
        ok: true,
        message: tf(t.okLangue, { langue: libelleLangue(langueGuide) }, langue),
      };
    } catch (erreur) {
      logErreur("guide.langueDefaut", erreur, { tenantId, logementId, langue: langueGuide });
      return echecGuide(langue, t, "erreurInattendue", undefined, 500);
    }
  },

  lieu: async (event) => {
    const langue = langueRequete(event);
    const t = traductionsGuideEditeur(langue);
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const logementId = String(donnees.get("logementId") ?? "");
    const nom = String(donnees.get("nom") ?? "").trim();
    const categorie = String(donnees.get("categorie") ?? "autre");
    const adresse = String(donnees.get("adresse") ?? "").trim();
    const url = String(donnees.get("url") ?? "").trim();
    const description = String(donnees.get("description") ?? "").trim();
    const ordre = Number(donnees.get("ordre") ?? 0);

    if (!nomLieuValide(nom)) {
      return echecGuide(langue, t, "erreurNomLieu");
    }
    if (!categorieLieuValide(categorie)) {
      return echecGuide(langue, t, "erreurCategorie");
    }
    if (!urlLieuValide(url || null)) {
      return echecGuide(langue, t, "erreurLien");
    }
    if (!Number.isInteger(ordre) || ordre < 0 || ordre > 1_000) {
      return echecGuide(langue, t, "erreurOrdre");
    }

    try {
      exigerGestionLogement(
        await perimetreDeSession(session, tenantId),
        logementId,
      );
      const lieu = await new DrizzleRecommandationsGuideRepository().creer({
        tenantId,
        logementId,
        nom,
        categorie,
        adresse: adresse || null,
        url: url || null,
        description: description || null,
        ordre,
      });
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "guide.lieu.creer",
          cible: lieu.id,
          ref: lieu.nom,
          payload: { categorie, ordre },
        }),
      );
      return {
        ok: true,
        message: tf(t.okLieu, { nom: lieu.nom }, langue),
      };
    } catch (erreur) {
      logErreur("guide.lieu", erreur, { tenantId, logementId });
      return echecGuide(langue, t, "erreurInattendue", undefined, 500);
    }
  },

  lieuVisibilite: async (event) => {
    const langue = langueRequete(event);
    const t = traductionsGuideEditeur(langue);
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const logementId = String(donnees.get("logementId") ?? "");
    const lieuId = String(donnees.get("lieuId") ?? "");
    try {
      exigerGestionLogement(
        await perimetreDeSession(session, tenantId),
        logementId,
      );
      const lieu =
        await new DrizzleRecommandationsGuideRepository().basculerVisibilite(
          tenantId,
          lieuId,
        );
      if (!lieu) {
        return echecGuide(langue, t, "erreurIntrouvable", undefined, 404);
      }
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "guide.lieu.visibilite",
          cible: lieu.id,
          ref: lieu.nom,
          payload: { visibleGuide: lieu.visibleGuide },
        }),
      );
      return {
        ok: true,
        message: tf(lieu.visibleGuide ? t.okVisible : t.okMasque, { nom: lieu.nom }, langue),
      };
    } catch (erreur) {
      logErreur("guide.lieuVisibilite", erreur, { tenantId, logementId });
      return echecGuide(langue, t, "erreurInattendue", undefined, 500);
    }
  },

  supprimerLieu: async (event) => {
    const langue = langueRequete(event);
    const t = traductionsGuideEditeur(langue);
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const logementId = String(donnees.get("logementId") ?? "");
    const lieuId = String(donnees.get("lieuId") ?? "");
    exigerConfirmation(donnees, {
      action: "supprimerLieu",
      retour: `/hote/logements/${logementId}/guide`,
      cible: lieuId,
    });
    try {
      exigerGestionLogement(
        await perimetreDeSession(session, tenantId),
        logementId,
      );
      const supprime = await new DrizzleRecommandationsGuideRepository().supprimer(
        tenantId,
        lieuId,
      );
      if (!supprime) {
        return echecGuide(langue, t, "erreurIntrouvable", undefined, 404);
      }
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "guide.lieu.supprimer",
          cible: lieuId,
        }),
      );
      return { ok: true, message: t.okLieuSupprime };
    } catch (erreur) {
      logErreur("guide.supprimerLieu", erreur, { tenantId, logementId });
      return echecGuide(langue, t, "erreurInattendue", undefined, 500);
    }
  },
} satisfies Actions;
