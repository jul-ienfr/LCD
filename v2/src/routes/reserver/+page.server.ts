import { fail, isRedirect, redirect } from "@sveltejs/kit";
import { ObtenirParametresFiscaux } from "@/application/use-cases/parametres-fiscaux";
import { DemanderReservationDirecte } from "@/application/use-cases/reservation-directe";
import { ReserverDirect } from "@/application/use-cases/reserver-direct";
import {
  appliquerReglesPrix,
  appliquerRemiseSejourTarifs,
  choisirRemiseSejour,
} from "@/application/prix-effectifs";
import { normaliserAttribution, sourceValide } from "@/domain/attribution";
import { moyenneAvis } from "@/domain/avis";
import { ajouterJours, dateIsoValide, nuitsEntre } from "@/domain/calendrier";
import { ErreurMetier } from "@/domain/erreurs";
import { montantTaxeSejour } from "@/domain/fiscal";
import { logementPubliable, capaciteDepassee } from "@/domain/logement";
import { sejourValide } from "@/domain/planning";
import { devisDirect, referenceDirecte } from "@/domain/reservation-directe";
import { withTenant } from "@/infrastructure/db/client";
import { DrizzleAvisRepository } from "@/infrastructure/db/repositories/avis-repository";
import { DrizzleBlocageRepository } from "@/infrastructure/db/repositories/blocage-repository";
import { DrizzleEcheancesPaiementRepository } from "@/infrastructure/db/repositories/echeances-paiement-repository";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { DrizzleParametresFiscauxRepository } from "@/infrastructure/db/repositories/parametres-fiscaux-repository";
import { DrizzlePromotionsRepository } from "@/infrastructure/db/repositories/promotions-repository";
import { DrizzleRestrictionSejourRepository } from "@/infrastructure/db/repositories/restriction-sejour-repository";
import { DrizzleReservationRepository } from "@/infrastructure/db/repositories/reservation-repository";
import { DrizzleTarifRepository } from "@/infrastructure/db/repositories/tarif-repository";
import { DrizzleTarificationRepository } from "@/infrastructure/db/repositories/tarification-repository";
import { DrizzleTenantRepository } from "@/infrastructure/db/repositories/tenant-repository";
import { auditLogs } from "@/infrastructure/db/schema";
import { jourParis } from "@/lib/date-paris";
import { formaterEuros } from "@/lib/format";
import { estLangue } from "@/lib/i18n-public";
import { traductionsReservation } from "@/lib/i18n/public/reservation";
import { logErreur } from "@/lib/logger";
import { langueRequetePublique } from "@/lib/server/langue";
import { moduleFermePour } from "@/lib/server/modules-tenant";
import { planifierSyncFournisseur } from "@/lib/server/fournisseur-outbox";
import { mesurerParcours } from "@/lib/server/mesure-ergonomie";
import {
  enregistrerEvenementSuivi,
  lireConsentementRequete,
  suiviActifPourTenant,
} from "@/lib/server/suivi";
import { photoLogement } from "@/lib/photos-logement";
import { creerTokenVoyageur } from "@/lib/voyageur-token";
import type { Actions, PageServerLoad } from "./$types";

/**
 * Ouverture des demandes : 18 mois de calendrier, 60 nuits par séjour
 * (mêmes bornes que le domaine `devisDirect`), arrivée à partir d'aujourd'hui.
 */
const JOURS_OUVERTURE = 548;
const NUITS_MAX = 60;
/**
 * Logements affichés par page sur la liste publique (spec 011, T050).
 * Sans plafond, un tenant qui accumule les annonces (ou une base de test)
 * produit un HTML de plus de 150 Ko et un DOM de plusieurs centaines de
 * cartes : chaque page reste légère, sans JavaScript, avec une pagination
 * par lien GET `?page=N`.
 */
const LOGEMENTS_PAR_PAGE = 12;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Champ de formulaire concerné par une erreur de dates. */
type ChampDevis = "debut" | "fin" | "dates" | "voyageurs";

export const load: PageServerLoad = async (event) => {
  const t = traductionsReservation(langueRequetePublique(event));
  const params = event.url.searchParams;
  const slug = params.get("tenant")?.trim() || "lcd";
  const dateMin = jourParis();
  const dateMax = ajouterJours(dateMin, JOURS_OUVERTURE);
  const source = normaliserAttribution({
    utmSource: params.get("utm_source"),
    utmMedium: params.get("utm_medium"),
    utmCampaign: params.get("utm_campaign"),
    widget: params.get("widget") === "1",
    codePromo: params.get("code"),
  });
  const attribution = {
    utm_source: params.get("utm_source") ?? "",
    utm_medium: params.get("utm_medium") ?? "",
    utm_campaign: params.get("utm_campaign") ?? "",
    widget: params.get("widget") === "1" ? "1" : "",
    code: params.get("code") ?? "",
  };
  const tenant = await new DrizzleTenantRepository().trouverParSlug(slug);
  // SC-011 : module « Site et paiement » fermé = réservation directe fermée.
  // Un visiteur n'a pas de session : la décision se prend ici, pas dans le hook.
  const siteFerme = tenant
    ? await moduleFermePour(tenant.id, "site_paiement")
    : false;

  if (!tenant || tenant.statut !== "actif" || siteFerme) {
    return {
      t,
      indisponible: true,
      slug,
      source,
      attribution,
      tenant: null,
      ventesSuspendues: false,
      logements: [],
      logementsTotal: 0,
      pageLogements: 1,
      pagesLogements: 1,
      logement: null,
      avis: [],
      moyenneLogement: null,
      voyageurs: 2,
      debut: "",
      fin: "",
      datesFournies: false,
      dateMin,
      dateMax,
      nuitsMax: NUITS_MAX,
      devis: null,
      taxe: null,
      erreurDevis: null,
      champDevis: null,
      erreur: null,
      reservationOk: null,
      refFormulaire: "",
    };
  }

  const logements = (
    await new DrizzleLogementRepository().listerParTenant(tenant.id)
  )
    .filter(logementPubliable)
    // Les plus récents d'abord : un logement tout juste publié apparaît en
    // tête de la page 1 (avec la pagination, il ne doit pas tomber en page 12).
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  const logement = logements.find((entree) => entree.id === params.get("logement"));
  // Pagination bornée : un `?page=` invalide, négatif ou hors plage retombe
  // sur une page existante (jamais une liste vide ni une erreur).
  const pagesLogements = Math.max(
    1,
    Math.ceil(logements.length / LOGEMENTS_PAR_PAGE),
  );
  const pageDemandee = Number(params.get("page"));
  const pageLogements =
    Number.isInteger(pageDemandee) && pageDemandee >= 1
      ? Math.min(pageDemandee, pagesLogements)
      : 1;
  const premierLogement = (pageLogements - 1) * LOGEMENTS_PAR_PAGE;
  const logementsPage = logements.slice(
    premierLogement,
    premierLogement + LOGEMENTS_PAR_PAGE,
  );

  const avisPublies = (
    await new DrizzleAvisRepository().listerParTenant(tenant.id)
  ).filter((avis) => avis.statut === "publie");
  const avisParLogement = new Map<string, typeof avisPublies>();
  for (const avis of avisPublies) {
    const liste = avisParLogement.get(avis.logementId) ?? [];
    liste.push(avis);
    avisParLogement.set(avis.logementId, liste);
  }
  const avisDuLogement = logement
    ? (avisParLogement.get(logement.id) ?? [])
    : [];

  const voyageurs = Math.min(20, Math.max(1, Number(params.get("voyageurs")) || 2));
  const debut = params.get("debut") ?? "";
  const fin = params.get("fin") ?? "";
  const datesFournies = Boolean(debut && fin);
  let devis = null as ReturnType<typeof devisDirect> | null;
  let erreurDevis: string | null = null;
  let champDevis: ChampDevis | null = null;

  if (logement && datesFournies) {
    // Validation en clair avant tout calcul : chaque refus dit quoi corriger.
    if (capaciteDepassee(logement.capaciteMax, voyageurs)) {
      erreurDevis = "CAPACITE_DEPASSEE";
      champDevis = "voyageurs";
    } else if (!dateIsoValide(debut) || !dateIsoValide(fin)) {
      erreurDevis = "DATES_INVALIDES";
      champDevis = "dates";
    } else if (!sejourValide(debut, fin)) {
      erreurDevis = "DEPART_AVANT";
      champDevis = "fin";
    } else if (debut < dateMin) {
      erreurDevis = "ARRIVEE_PASSEE";
      champDevis = "debut";
    } else if (debut > dateMax) {
      erreurDevis = "ARRIVEE_LOINTAINE";
      champDevis = "debut";
    } else if (nuitsEntre(debut, fin) > NUITS_MAX) {
      erreurDevis = "SEJOUR_TROP_LONG";
      champDevis = "fin";
    } else {
      try {
        const tarification = new DrizzleTarificationRepository();
        const [
          tarifs,
          saisons,
          reglesLastMinute,
          reglesGap,
          remisesSejour,
          plancherCentimes,
        ] = await Promise.all([
          new DrizzleTarifRepository().listerParMois(
            tenant.id,
            logement.id,
            debut,
            fin,
          ),
          tarification.listerSaisons(tenant.id, logement.id),
          tarification.listerReglesLastMinute(tenant.id, logement.id),
          tarification.listerReglesGap(tenant.id, logement.id),
          tarification.listerRemisesSejour(tenant.id, logement.id),
          tarification.lirePlancher(tenant.id, logement.id),
        ]);
        let occupations: { debut: string; fin: string }[] = [];
        if (reglesGap.length > 0) {
          const [reservations, blocages] = await Promise.all([
            new DrizzleReservationRepository().listerParMois(
              tenant.id,
              ajouterJours(debut, -14),
              ajouterJours(fin, 14),
            ),
            new DrizzleBlocageRepository().listerParMois(
              tenant.id,
              ajouterJours(debut, -14),
              ajouterJours(fin, 14),
            ),
          ]);
          occupations = [
            ...reservations
              .filter(
                (reservation) =>
                  reservation.logementId === logement.id &&
                  reservation.statut !== "annulee",
              )
              .map((reservation) => ({
                debut: reservation.debut,
                fin: ajouterJours(
                  reservation.fin,
                  logement.bufferJours ?? 0,
                ),
              })),
            ...blocages
              .filter((blocage) => blocage.logementId === logement.id)
              .map((blocage) => ({
                debut: blocage.debut,
                fin: ajouterJours(blocage.fin, logement.bufferJours ?? 0),
              })),
          ];
        }
        const avecRegles = appliquerReglesPrix(
          tarifs.filter((tarif) => tarif.date < fin),
          {
            saisons,
            reglesLastMinute,
            reglesGap,
            occupations,
            plancherCentimes,
            logementId: logement.id,
            aujourdHui: jourParis(),
          },
        );
        const tarifsEffectifs = appliquerRemiseSejourTarifs(
          avecRegles,
          nuitsEntre(debut, fin),
          choisirRemiseSejour(remisesSejour, nuitsEntre(debut, fin)),
          plancherCentimes > 0 ? plancherCentimes : 1,
        );
        devis = devisDirect(
          debut,
          fin,
          tarifsEffectifs.map((tarif) => ({
            date: tarif.date,
            prixCentimes: tarif.prixCentimes,
            prixParPersonneCentimes: tarif.prixParPersonneCentimes ?? undefined,
            personnesIncluses: tarif.personnesIncluses,
            detail: tarif.detail,
          })),
          { voyageurs },
        );
      } catch (error) {
        if (isRedirect(error)) throw error;
        if (error instanceof ErreurMetier) {
          erreurDevis =
            error.code === "TARIF_MANQUANT" ? "TARIF_MANQUANT" : error.code;
          champDevis = "dates";
        } else {
          throw error;
        }
      }
    }
  }

  // Taxe de séjour : uniquement si l'hôte en a paramétré une.
  let taxe: { montant: string; montantCentimes: number } | null = null;
  if (devis) {
    const fiscal = await new ObtenirParametresFiscaux(
      new DrizzleParametresFiscauxRepository(),
    ).executer(tenant.id);
    if (fiscal.taxeSejourNuitPersonneCentimes > 0) {
      const montantCentimes = montantTaxeSejour({
        nuits: devis.nuits,
        voyageurs,
        taxeSejourNuitPersonneCentimes: fiscal.taxeSejourNuitPersonneCentimes,
        taxeSejourPlafondCentimes: fiscal.taxeSejourPlafondCentimes,
      });
      taxe = {
        montant: formaterEuros(montantCentimes),
        montantCentimes,
      };
    }
  }

  const refOk = params.get("ok");
  const reservationOk = refOk
    ? await new DrizzleReservationRepository().trouverParRef(tenant.id, refOk)
    : null;
  const tokenOk = reservationOk
    ? creerTokenVoyageur({
        tenantId: tenant.id,
        logementId: reservationOk.logementId,
        reservationId: reservationOk.id,
      })
    : null;

  /* --- Mesure (T089) : étape du parcours de réservation --- */
  // Une seule étape est mesurée par vue, déduite de l'URL réellement servie :
  // confirmation (retour de demande), prix (devis calculé), dates saisies,
  // sinon l'accueil du tunnel. Aucun identifiant ni texte saisi n'est transmis.
  await mesurerParcours(event, tenant.id, {
    nom: "etape_vue",
    parcoursId: "P-RESA",
    surface: "reservation",
    route: "/reserver",
    etape: reservationOk
      ? "confirmation"
      : devis
        ? "prix"
        : datesFournies
          ? "dates"
          : "accueil",
    role: "visiteur",
  });

  return {
    t,
    indisponible: false,
    slug,
    tenant: { nom: tenant.nom },
    ventesSuspendues: tenant.ventesSuspendues,
    logements: logementsPage.map((entree, index) => {
      const avis = avisParLogement.get(entree.id) ?? [];
      return {
        id: entree.id,
        nom: entree.nom,
        adresse: entree.adresse ?? null,
        capaciteMax: entree.capaciteMax ?? null,
        // Index global : la photo par défaut d'un logement ne change pas
        // quand on passe d'une page à l'autre.
        photo: photoLogement(entree.code, premierLogement + index),
        moyenne: moyenneAvis(avis.map((entreeAvis) => entreeAvis.note)),
        avis: avis.length,
      };
    }),
    logementsTotal: logements.length,
    pageLogements,
    pagesLogements,
    logement: logement
      ? {
          id: logement.id,
          nom: logement.nom,
          adresse: logement.adresse ?? null,
          capaciteMax: logement.capaciteMax ?? null,
          photo: photoLogement(logement.code),
        }
      : null,
    avis: avisDuLogement.slice(0, 5).map((avis) => ({
      id: avis.id,
      nom: avis.nom,
      note: avis.note,
      commentaire: avis.commentaire ?? null,
      date: avis.createdAt.toISOString().slice(0, 10),
    })),
    moyenneLogement: moyenneAvis(avisDuLogement.map((avis) => avis.note)),
    voyageurs,
    debut,
    fin,
    datesFournies,
    dateMin,
    dateMax,
    nuitsMax: NUITS_MAX,
    devis: devis
      ? {
          nuits: devis.nuits,
          total: formaterEuros(devis.totalCentimes),
          totalCentimes: devis.totalCentimes,
          prixNuitCentimes: Math.round(devis.totalCentimes / devis.nuits),
          supplement: formaterEuros(devis.supplementPersonnesCentimes),
          supplementCentimes: devis.supplementPersonnesCentimes,
          lignes: devis.lignes.map((ligne) => ({
            date: ligne.date,
            prix: formaterEuros(ligne.prixCentimes),
            detail: ligne.detail ?? [],
            supplement:
              (ligne.supplementPersonnesCentimes ?? 0) > 0
                ? formaterEuros(ligne.supplementPersonnesCentimes ?? 0)
                : null,
            incluses: ligne.personnesIncluses ?? null,
          })),
        }
      : null,
    taxe,
    erreurDevis,
    champDevis,
    erreur: params.get("erreur"),
    reservationOk: reservationOk
      ? {
          ref: reservationOk.ref,
          debut: reservationOk.debut,
          fin: reservationOk.fin,
          montant: formaterEuros(reservationOk.montantCentimes),
          statut: reservationOk.statut,
          lienVoyageur: tokenOk
            ? `/voyageur?t=${encodeURIComponent(tokenOk)}`
            : null,
        }
      : null,
    refFormulaire: referenceDirecte(crypto.randomUUID()),
    source,
    attribution,
  };
};

function texte(donnees: FormData, nom: string): string {
  return String(donnees.get(nom) ?? "").trim();
}

function retour(slug: string, suffixe: string): never {
  redirect(303, `/reserver?tenant=${encodeURIComponent(slug)}&${suffixe}`);
}

/**
 * Valeurs saisies, renvoyées telles quelles à la page en cas d'échec (T041) :
 * l'utilisateur ne ressaisit jamais son nom ni son e-mail.
 */
interface ValeursDemande {
  nom: string;
  email: string;
}

export const actions = {
  default: async (event) => {
    const { request } = event;
    const donnees = await request.formData();
    const slug = texte(donnees, "tenant") || "lcd";
    const langue = texte(donnees, "lang");
    const valeurs: ValeursDemande = {
      nom: texte(donnees, "nom"),
      email: texte(donnees, "email"),
    };
    const erreurs: Record<string, string> = {};

    const tenant = await new DrizzleTenantRepository().trouverParSlug(slug);
    if (!tenant || tenant.statut !== "actif") {
      return fail(400, {
        valeurs,
        erreurs: { global: "SITE_INDISPONIBLE" },
      });
    }
    if (tenant.ventesSuspendues) {
      return fail(400, {
        valeurs,
        erreurs: { global: "VENTES_SUSPENDUES" },
      });
    }
    // SC-011 : module fermé, aucune demande créée — le refus est explicite et
    // porte le même code que l'affichage de la page indisponible.
    if (await moduleFermePour(tenant.id, "site_paiement")) {
      return fail(400, {
        valeurs,
        erreurs: { global: "SITE_INDISPONIBLE" },
      });
    }
    if (texte(donnees, "site")) {
      // Piège à robots : aucune écriture, aucun message exploitable.
      return fail(400, {
        valeurs,
        erreurs: { global: "DEMANDE_REFUSEE" },
      });
    }

    if (valeurs.nom.length < 2 || valeurs.nom.length > 120) {
      erreurs.nom = "NOM_INVALIDE";
    }
    if (!EMAIL.test(valeurs.email)) {
      erreurs.email = "EMAIL_INVALIDE";
    }
    if (Object.keys(erreurs).length > 0) {
      // Mesure (T089) : erreur de formulaire — le code d'erreur n'est pas
      // transmis, seule l'étape fautive est mesurée.
      await mesurerParcours(event, tenant.id, {
        nom: "erreur_formulaire",
        parcoursId: "P-RESA",
        surface: "reservation",
        route: "/reserver",
        etape: "coordonnees",
        resultat: "erreur",
        role: "visiteur",
      });
      return fail(400, { valeurs, erreurs });
    }

    const logementId = texte(donnees, "logementId");
    const ref = texte(donnees, "ref") || referenceDirecte(crypto.randomUUID());
    const sourceFormulaire = texte(donnees, "source");
    const source = sourceValide(sourceFormulaire)
      ? sourceFormulaire
      : normaliserAttribution({
          utmSource: texte(donnees, "utm_source"),
          utmMedium: texte(donnees, "utm_medium"),
          utmCampaign: texte(donnees, "utm_campaign"),
          widget: texte(donnees, "widget") === "1",
          codePromo: texte(donnees, "code"),
        });
    const suffixeLangue =
      estLangue(langue) && langue !== "fr"
        ? `&lang=${encodeURIComponent(langue)}`
        : "";

    try {
      const logement = await new DrizzleLogementRepository().trouverParId(
        tenant.id,
        logementId,
      );
      const mode = logement?.modeReservation ?? "demande";
      const demander = new DemanderReservationDirecte(
        new DrizzleTarifRepository(),
        new DrizzleReservationRepository(),
        new DrizzleBlocageRepository(),
        new DrizzleLogementRepository(),
        new DrizzleRestrictionSejourRepository(),
        new DrizzleTarificationRepository(),
      );
      const demande = {
        tenantId: tenant.id,
        logementId,
        ref,
        clientNom: valeurs.nom,
        clientEmail: valeurs.email,
        langue: estLangue(langue) ? langue : "fr",
        voyageurs: Number(texte(donnees, "voyageurs")),
        debut: texte(donnees, "debut"),
        fin: texte(donnees, "fin"),
        source,
      };
      const reservation =
        mode === "instant"
          ? (
              await new ReserverDirect(
                demander,
                new DrizzleParametresFiscauxRepository(),
                new DrizzlePromotionsRepository(),
                new DrizzleEcheancesPaiementRepository(),
              ).executer({
                ...demande,
                codePromo: texte(donnees, "code") || null,
              })
            ).reservation
          : (await demander.executer(demande)).reservation;

      await withTenant(tenant.id, (tx) =>
        tx.insert(auditLogs).values({
          tenantId: tenant.id,
          qui: "voyageur",
          action:
            mode === "instant" ? "reservation.creer" : "reservation.demande",
          cible: reservation.ref,
          ref,
          payload: {
            logementId: reservation.logementId,
            debut: reservation.debut,
            fin: reservation.fin,
            voyageurs: reservation.voyageurs,
            source,
          },
        }),
      );

      // Mesure et synchronisation ne doivent jamais faire échouer la demande :
      // la réservation est déjà enregistrée à ce stade.
      try {
        const consentement = lireConsentementRequete(event);
        if (consentement && (await suiviActifPourTenant(tenant.id))) {
          await enregistrerEvenementSuivi(event, tenant.id, consentement, {
            type: "conversion",
            nom: "reservation_demandee",
            page: "/reserver",
            valeurCentimes: reservation.montantCentimes,
            metadata: {
              ref: reservation.ref,
              logementId: reservation.logementId,
              voyageurs: reservation.voyageurs,
            },
          });
        }
        planifierSyncFournisseur(tenant.id, reservation.logementId);
      } catch (error) {
        logErreur("reserver.demander.suivi", error, { tenantId: tenant.id });
      }

      // Mesure (T089) : le parcours de réservation est réussi. Événement fermé,
      // sans référence nominative ni montant (la conversion ci-dessus porte le
      // montant, cette mesure porte la réussite du parcours).
      await mesurerParcours(event, tenant.id, {
        nom: "parcours_reussi",
        parcoursId: "P-RESA",
        surface: "reservation",
        route: "/reserver",
        etape: "demande",
        resultat: "succes",
        role: "visiteur",
      });

      retour(
        slug,
        `ok=${encodeURIComponent(reservation.ref)}&logement=${reservation.logementId}${suffixeLangue}`,
      );
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (error instanceof ErreurMetier) {
        // Erreur métier : on réaffiche la page avec la cause et les valeurs.
        return fail(400, {
          valeurs,
          erreurs: { global: error.code },
        });
      }
      logErreur("reserver.demander", error, { tenantId: tenant.id });
      return fail(500, {
        valeurs,
        erreurs: { global: "ERREUR_INATTENDUE" },
      });
    }
  },
} satisfies Actions;
