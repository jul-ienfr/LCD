/**
 * T604 — Page publique guide voyageur `/guide/[token]`.
 *
 * Accès sans compte, sans JS obligatoire (HTML-first, règle 1).
 * Le token HMAC est vérifié AVANT toute lecture du payload (règle 11) :
 * `verifierLienGuide` retourne `null` sur toute anomalie sans jamais lever.
 *
 * T608 — La page porte aussi la demande d'extra (départ tardif, arrivée
 * anticipée, lit bébé...). Le voyageur *propose* ; le prix indicatif vient du
 * domaine (`prixDepartTardif`, `prixArriveeAnticipee`) et un humain du staff
 * valide dans `/hote/demandes-extra`.
 *
 * `export const csr = false` : route publique voyageur, aucun îlot JS (règle 3).
 */
import { isRedirect, redirect } from "@sveltejs/kit";
import { DemanderExtra } from "@/application/use-cases/demander-extra";
import {
  TYPES_EXTRA,
  type StatutDemandeExtra,
  type TypeExtra,
} from "@/domain/demande-extra";
import { ErreurMetier } from "@/domain/erreurs";
import { echecSaisie } from "@/lib/server/saisie";
import {
  ORDRE_SECTIONS_GUIDE,
  resoudreContenuSection,
  verifierLienGuide,
  type GuideVoyageur,
  type LangueGuide,
} from "@/domain/guide-voyageur";
import { nuitsEntre } from "@/domain/calendrier";
import { PLANCHER_ABSOLU_CENTIMES } from "@/domain/recommandation-prix";
import { withTenant } from "@/infrastructure/db/client";
import { DrizzleDemandesExtraRepository } from "@/infrastructure/db/repositories/demandes-extra-repository";
import {
  DrizzleAccesSerrureRepository,
  DrizzleGuideContenusRepository,
} from "@/infrastructure/db/repositories/guides-repository";
import { DrizzleFilsVoyageurRepository } from "@/infrastructure/db/repositories/fils-voyageur-repository";
import { DrizzleRecommandationsGuideRepository } from "@/infrastructure/db/repositories/recommandations-guide-repository";
import { recommandationsVisibles } from "@/domain/recommandation-guide";
import { OuvrirFil } from "@/application/use-cases/ouvrir-fil";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { DrizzleReservationRepository } from "@/infrastructure/db/repositories/reservation-repository";
import { auditLogs } from "@/infrastructure/db/schema";
import { env } from "@/lib/env";
import { catalogueInvite } from "@/lib/i18n/catalogues/invite";
import { formaterEuros } from "@/lib/i18n/formater";
import { logErreur } from "@/lib/logger";
import { langueRequetePublique } from "@/lib/server/langue";
import type { Actions, PageServerLoad } from "./$types";

export const csr = false;

/** Clés du catalogue invité (`guide`) portant les libellés affichés. */
const CLES_SECTION: Record<string, string> = {
  arrivee: "sectionArrivee",
  wifi: "sectionWifi",
  sejour: "sectionSejour",
  depart: "sectionDepart",
  urgence: "sectionUrgence",
};

const CLES_STATUT_EXTRA: Record<StatutDemandeExtra, string> = {
  demande: "statutDemande",
  validee: "statutValidee",
  refusee: "statutRefusee",
  facturee: "statutFacturee",
};

const CLES_TYPE_EXTRA: Record<TypeExtra, string> = {
  "depart-tardif": "extraDepartTardif",
  "arrivee-anticipee": "extraArriveeAnticipee",
  "lit-bebe": "extraLitBebe",
  "menage-supplementaire": "extraMenageSupplementaire",
  transfert: "extraTransfert",
  autre: "extraAutre",
};

const CLES_CATEGORIE_LIEU: Record<string, string> = {
  restaurant: "lieuRestaurant",
  cafe: "lieuCafe",
  commerce: "lieuCommerce",
  activite: "lieuActivite",
  plage: "lieuPlage",
  service: "lieuService",
  autre: "lieuAutre",
};

function texte(donnees: FormData, nom: string): string {
  return String(donnees.get(nom) ?? "").trim();
}

/**
 * Prix indicatif d'une nuit, base des suppléments temporaires. Si le montant de
 * la réservation est inexploitable (import sans prix), on retombe sur le
 * plancher tarifaire : la demande reste une proposition, jamais une erreur.
 */
function prixNuitIndicatif(reservation: {
  montantCentimes: number;
  debut: string;
  fin: string;
}): number {
  const nuits = nuitsEntre(reservation.debut, reservation.fin);
  if (nuits > 0 && reservation.montantCentimes > 0) {
    return Math.round(reservation.montantCentimes / nuits);
  }
  return PLANCHER_ABSOLU_CENTIMES;
}

export const load: PageServerLoad = async (event) => {
  const { params, url } = event;
  const langue = langueRequetePublique(event);
  const t = catalogueInvite(langue).guide;
  // Règle 11 : vérifier la signature HMAC AVANT toute lecture du payload.
  const payload = verifierLienGuide(env.BETTER_AUTH_SECRET, params.token);
  if (!payload) return { indisponible: "invalide" as const, langue, t };

  // Vérifier que la réservation existe et correspond au logement.
  const reservation = await new DrizzleReservationRepository().trouverParId(
    payload.tenantId,
    payload.reservationId,
  );
  if (!reservation || reservation.logementId !== payload.logementId) {
    return { indisponible: "reservation" as const, langue, t };
  }

  // Charger le logement, les contenus du guide et le code d'accès actif.
  const [logement, contenus, acces, lieux] = await Promise.all([
    new DrizzleLogementRepository().trouverParId(
      payload.tenantId,
      payload.logementId,
    ),
    new DrizzleGuideContenusRepository().listerParLogement(
      payload.tenantId,
      payload.logementId,
    ),
    new DrizzleAccesSerrureRepository().listerParReservation(
      payload.tenantId,
      reservation.id,
    ),
    new DrizzleRecommandationsGuideRepository().listerParLogement(
      payload.tenantId,
      payload.logementId,
    ),
  ]);
  if (!logement) return { indisponible: "logement" as const, langue, t };
  const accesActif = acces.find((ligne) => ligne.code) ?? null;

  // Construire le guide virtuel pour la résolution par langue.
  const langueDefaut: LangueGuide =
    (logement.guideLangueDefaut as LangueGuide) ?? "fr";
  const sections = new Map<
    string,
    Record<string, { langue: LangueGuide; titre: string; corps: string }>
  >();
  for (const c of contenus) {
    if (!sections.has(c.section)) sections.set(c.section, {});
    sections.get(c.section)![c.langue] = {
      langue: c.langue,
      titre: c.titre,
      corps: c.corps,
    };
  }
  const guide: GuideVoyageur = {
    logementId: logement.id,
    langueParDefaut: langueDefaut,
    telUrgence: logement.urgenceTel ?? null,
    sections: Object.fromEntries(sections),
  };

  // Résoudre chaque section dans la langue du visiteur, avec repli sur la
  // langue par défaut du guide puis sur le français (domaine).
  const sectionsAffichees = ORDRE_SECTIONS_GUIDE.map((section) => {
    const libelle =
      t[CLES_SECTION[section] as keyof typeof t] ?? section;
    const contenu = resoudreContenuSection(guide, section, langue);
    return {
      section,
      libelle,
      titre: contenu?.titre ?? libelle,
      corps: contenu?.corps ?? null,
    };
  }).filter((s) => s.corps !== null);

  return {
    indisponible: null,
    token: params.token,
    langue,
    t,
    logementNom: logement.nom,
    checkinHeure: logement.checkinHeure ?? null,
    checkinInstructions: logement.checkinInstructions ?? null,
    wifiSsid: logement.wifiSsid ?? null,
    wifiPassword: logement.wifiPassword ?? null,
    wifiQrUrl: `/api/wifi/${logement.id}/qr?t=${encodeURIComponent(params.token)}`,
    wifiProfilUrl: `/api/wifi/${logement.id}/profil?t=${encodeURIComponent(params.token)}`,
    urgenceTel: logement.urgenceTel ?? null,
    guidePartenaireNom: logement.guidePartenaireNom ?? null,
    guidePartenaireUrl: logement.guidePartenaireUrl ?? null,
    sections: sectionsAffichees,
    recommandations: recommandationsVisibles(lieux).map((lieu) => ({
      id: lieu.id,
      nom: lieu.nom,
      categorie:
        t[CLES_CATEGORIE_LIEU[lieu.categorie] as keyof typeof t] ??
        lieu.categorie,
      adresse: lieu.adresse,
      url: lieu.url,
      description: lieu.description,
    })),
    codeAcces: accesActif
      ? {
          code: accesActif.code ?? "",
          valideDe: accesActif.valideDe,
          valideA: accesActif.valideA,
          fournisseur: accesActif.fournisseur,
        }
      : null,
    debut: reservation.debut,
    fin: reservation.fin,
    // T608 — demandes d'extras déjà déposées, du plus récent au plus ancien.
    demandes: (
      await new DrizzleDemandesExtraRepository().listerParReservation(
        payload.tenantId,
        reservation.id,
      )
    ).map((demande) => ({
      id: demande.id,
      libelle:
        t[CLES_TYPE_EXTRA[demande.type as TypeExtra] as keyof typeof t] ??
        demande.type,
      message: demande.message,
      prixFormatte: formaterEuros(demande.prixCentimes, langue),
      statut: demande.statut,
      libelleStatut:
        t[CLES_STATUT_EXTRA[demande.statut] as keyof typeof t] ??
        demande.statut,
      motifRefus: demande.motifRefus,
    })),
    types: TYPES_EXTRA.map((type) => ({
      valeur: type,
      libelle: t[CLES_TYPE_EXTRA[type] as keyof typeof t],
    })),
    extraOk: url.searchParams.get("extra") === "ok",
    extraErreur: url.searchParams.get("erreur"),
    messageOk: url.searchParams.get("message") === "ok",
  };
};

export const actions: Actions = {
  /** T608 — Le voyageur propose un extra ; le staff décide ensuite. */
  extra: async (event) => {
    const { params, request } = event;
    // Règle 11 : signature vérifiée avant toute lecture du payload.
    const payload = verifierLienGuide(env.BETTER_AUTH_SECRET, params.token);
    if (!payload) redirect(303, "/guide/invalide");

    const donnees = await request.formData();
    const type = texte(donnees, "type");
    const message = texte(donnees, "message") || null;
    const retour = `/guide/${encodeURIComponent(params.token)}`;

    // La réservation est revalidée côté serveur : le payload signé ne donne
    // jamais le droit d'écrire sur un autre logement.
    const reservation = await new DrizzleReservationRepository().trouverParId(
      payload.tenantId,
      payload.reservationId,
    );
    if (!reservation || reservation.logementId !== payload.logementId) {
      return echecSaisie(donnees, "reservation");
    }

    try {
      const demande = await new DemanderExtra({
        demandes: new DrizzleDemandesExtraRepository(),
      }).executer({
        tenantId: payload.tenantId,
        logementId: payload.logementId,
        reservationId: reservation.id,
        type,
        message,
        prixNuitCentimes: prixNuitIndicatif(reservation),
      });

      await withTenant(payload.tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId: payload.tenantId,
          qui: "voyageur",
          action: "extra.demande",
          cible: demande.ref,
          ref: demande.ref,
          payload: {
            demandeId: demande.id,
            reservationId: reservation.id,
            type: demande.type,
            prixCentimes: demande.prixCentimes,
            cree: demande.cree,
          },
        }),
      );
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (error instanceof ErreurMetier) {
        return echecSaisie(donnees, "extra");
      }
      logErreur("extra.demander", error, {
        tenantId: payload.tenantId,
        reservationId: payload.reservationId,
      });
      return echecSaisie(donnees, "extra", { statut: 500 });
    }

    redirect(303, `${retour}?extra=ok`);
  },

  /** T133 — Le voyageur écrit à l'hôte depuis le guide : le message arrive dans l'inbox. */
  message: async (event) => {
    const { params, request } = event;
    const langue = langueRequetePublique(event);
    const t = catalogueInvite(langue).guide;
    const payload = verifierLienGuide(env.BETTER_AUTH_SECRET, params.token);
    if (!payload) redirect(303, "/guide/invalide");

    const donnees = await request.formData();
    const contenu = texte(donnees, "messageHote").slice(0, 2_000);
    const retour = `/guide/${encodeURIComponent(params.token)}`;
    if (contenu.length < 2) {
      return echecSaisie(donnees, "message");
    }

    const reservation = await new DrizzleReservationRepository().trouverParId(
      payload.tenantId,
      payload.reservationId,
    );
    if (!reservation || reservation.logementId !== payload.logementId) {
      return echecSaisie(donnees, "reservation");
    }

    try {
      const fils = new DrizzleFilsVoyageurRepository();
      // Un fil exige un contact : les réservations saisies à la main n'ont
      // souvent pas d'email. On retombe alors sur un identifiant de repli
      // stable de la réservation plutôt que de refuser le message.
      const emailGuide =
        reservation.clientEmail?.trim() ||
        `guide-${reservation.id.slice(0, 8)}@lcd.invalid`;
      const { fil } = await new OuvrirFil(fils).executer({
        tenantId: payload.tenantId,
        logementId: payload.logementId,
        reservationId: reservation.id,
        voyageurNom: reservation.clientNom ?? t.defautVoyageur,
        voyageurEmail: emailGuide,
        langue,
      });
      const message = await fils.creerMessage({
        tenantId: payload.tenantId,
        filId: fil.id,
        ref: `guide-${crypto.randomUUID()}`,
        canal: "guide",
        sens: "entrant",
        contenu,
        expediteur: t.expediteurGuide,
        statut: "recu",
        envoyeAt: new Date(),
      });
      await fils.mettreAJour(payload.tenantId, fil.id, {
        dernierMessageAt: message.createdAt,
        statut: "en_attente",
      });
      await withTenant(payload.tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId: payload.tenantId,
          qui: "voyageur",
          action: "guide.message",
          cible: message.id,
          ref: reservation.ref,
          payload: { filId: fil.id },
        }),
      );
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (error instanceof ErreurMetier) {
        return echecSaisie(donnees, "message");
      }
      logErreur("guide.message", error, {
        tenantId: payload.tenantId,
        reservationId: payload.reservationId,
      });
      return echecSaisie(donnees, "message", { statut: 500 });
    }

    redirect(303, `${retour}?message=ok`);
  },
};
