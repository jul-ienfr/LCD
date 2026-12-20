import { isRedirect, redirect } from "@sveltejs/kit";
import { ChangerStatutCommandeExtra } from "@/application/use-cases/changer-statut-commande-extra";
import { CreerExtra } from "@/application/use-cases/creer-extra";
import { ErreurMetier } from "@/domain/erreurs";
import {
  TRANSITIONS_COMMANDE_EXTRA,
  type StatutCommandeExtra,
} from "@/domain/extra";
import { bornerPage, nombreDePages } from "@/domain/pagination";
import { withTenant } from "@/infrastructure/db/client";
import { DrizzleCommandeExtraRepository } from "@/infrastructure/db/repositories/commande-extra-repository";
import { DrizzleExtraRepository } from "@/infrastructure/db/repositories/extra-repository";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { DrizzleReservationRepository } from "@/infrastructure/db/repositories/reservation-repository";
import { auditLogs } from "@/infrastructure/db/schema";
import { centimesDepuisSaisie, formaterEuros } from "@/lib/format";
import { traductionsExtras } from "@/lib/i18n-extras";
import { filtrerParPerimetre } from "@/domain/perimetre";
import { logErreur } from "@/lib/logger";
import { echecSaisie } from "@/lib/server/saisie";
import { perimetreDeSession } from "@/lib/server/perimetre";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import type { Actions, PageServerLoad } from "./$types";
import { langueRequete } from "@/lib/server/langue";

const STATUTS: StatutCommandeExtra[] = [
  "demandee",
  "confirmee",
  "refusee",
  "livree",
];

function texte(donnees: FormData, nom: string): string {
  return String(donnees.get(nom) ?? "").trim();
}

function retour(suffixe: string): never {
  redirect(303, `/hote/extras?${suffixe}`);
}

export const load: PageServerLoad = async (event) => {
  const langue = langueRequete(event);
  const t = traductionsExtras(langueRequete(event));
  const session = requireRole(event, ["admin", "hote"]);
  const tenantId = tenantIdDeSession(session);

  // FR-026 : les commandes sont paginées côté SQL — une page bornée, jamais
  // tout l'historique du tenant. La page d'extras reste bornée de la même
  // façon ; le catalogue se compte sans charger les lignes.
  const bornee = bornerPage(
    event.url.searchParams.get("page"),
    event.url.searchParams.get("taille"),
  );
  const repoExtras = new DrizzleExtraRepository();
  const repoCommandes = new DrizzleCommandeExtraRepository();

  const [extras, totalExtras, commandes, totalCommandes, logements] =
    await Promise.all([
      repoExtras.listerPage(tenantId, {
        limit: bornee.taille,
        offset: bornee.decalage,
      }),
      repoExtras.compter(tenantId),
      repoCommandes.listerPage(tenantId, {
        limit: bornee.taille,
        offset: bornee.decalage,
      }),
      repoCommandes.compter(tenantId),
      filtrerParPerimetre(
      await perimetreDeSession(session, tenantId),
      await new DrizzleLogementRepository().listerParTenant(tenantId),
    ),
    ]);
  // FR-026 : seules les réservations référencées par les commandes affichées
  // sont chargées, pas tout l'historique du tenant.
  const reservations = await new DrizzleReservationRepository().listerParIds(
    tenantId,
    commandes.map((commande) => commande.reservationId),
  );

  const parExtra = new Map(extras.map((extra) => [extra.id, extra]));
  // Les commandes affichées peuvent porter sur un extra d'une autre page du
  // catalogue : on complète la table de noms par une lecture ciblée (au plus
  // une par commande affichée), jamais par le catalogue entier.
  const extraIdsAbsents = [
    ...new Set(
      commandes
        .map((commande) => commande.extraId)
        .filter((id) => !parExtra.has(id)),
    ),
  ];
  if (extraIdsAbsents.length > 0) {
    const manquants = await Promise.all(
      extraIdsAbsents.map((id) => repoExtras.trouverParId(tenantId, id)),
    );
    for (const extra of manquants) {
      if (extra) parExtra.set(extra.id, extra);
    }
  }
  const parLogement = new Map(logements.map((logement) => [logement.id, logement]));
  const parReservation = new Map(
    reservations.map((reservation) => [reservation.id, reservation]),
  );

  const pagesExtras = nombreDePages(totalExtras, bornee.taille);
  const pagesCommandes = nombreDePages(totalCommandes, bornee.taille);
  const lien = (numero: number) => `/hote/extras?page=${numero}`;

  return { t,
    logements: logements.map((logement) => ({
      id: logement.id,
      nom: logement.nom,
      code: logement.code,
    })),
    extras: extras.map((extra) => ({
      id: extra.id,
      code: extra.code,
      nom: extra.nom,
      description: extra.description,
      prix: formaterEuros(extra.prixCentimes),
      actif: extra.actif,
      logement: extra.logementId
        ? (parLogement.get(extra.logementId)?.nom ?? extra.logementId)
        : null,
    })),
    commandes: commandes.map((commande) => ({
      id: commande.id,
      ref: commande.ref,
      extra: parExtra.get(commande.extraId)?.nom ?? commande.extraId,
      quantite: commande.quantite,
      total: formaterEuros(commande.totalCentimes),
      reservation:
        parReservation.get(commande.reservationId)?.ref ??
        commande.reservationId,
      statut: commande.statut,
      transitions: TRANSITIONS_COMMANDE_EXTRA[commande.statut],
    })),
    pagination: {
      page: Math.min(bornee.page, Math.max(pagesExtras, pagesCommandes)),
      pages: Math.max(pagesExtras, pagesCommandes),
      pagesExtras,
      pagesCommandes,
      taille: bornee.taille,
      totalExtras,
      totalCommandes,
      lienPrecedent:
        bornee.page > 1 ? lien(Math.max(1, bornee.page - 1)) : null,
      lienSuivant:
        bornee.page < Math.max(pagesExtras, pagesCommandes)
          ? lien(bornee.page + 1)
          : null,
    },
    langue: langueRequete(event),
    ok: event.url.searchParams.get("ok"),
    okNom: event.url.searchParams.get("nom"),
    erreur: event.url.searchParams.get("erreur"),
  };
};

export const actions = {
  creer: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const prixCentimes = centimesDepuisSaisie(texte(donnees, "prixEuros"));
    const extraNom = texte(donnees, "nom");

    if (prixCentimes === null) {
      return echecSaisie(donnees, "prix");
    }

    try {
      const logementId = texte(donnees, "logementId") || null;
      if (logementId) {
        const logement = await new DrizzleLogementRepository().trouverParId(
          tenantId,
          logementId,
        );
        if (!logement) return echecSaisie(donnees, "logement");
      }

      const extra = await new CreerExtra(new DrizzleExtraRepository()).executer({
        tenantId,
        logementId,
        code: texte(donnees, "code"),
        nom: extraNom,
        description: texte(donnees, "description"),
        prixCentimes,
      });

      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.id,
          action: "extra.creer",
          cible: extra.id,
          ref: extra.code,
          payload: { prixCentimes: extra.prixCentimes },
        }),
      );
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (error instanceof ErreurMetier) {
        return echecSaisie(donnees, error.message);
      }
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "23505"
      ) {
        return echecSaisie(donnees, "code-existant");
      }
      logErreur("extras.creer", error, { tenantId });
      return echecSaisie(donnees, "inattendu", { statut: 500 });
    }

    retour(`ok=cree&nom=${encodeURIComponent(extraNom)}`);
  },

  statut: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const commandeId = texte(donnees, "commandeId");
    const statut = texte(donnees, "statut") as StatutCommandeExtra;

    if (!commandeId || !STATUTS.includes(statut)) {
      return echecSaisie(donnees, "statut");
    }

    try {
      const commande = await new ChangerStatutCommandeExtra(
        new DrizzleCommandeExtraRepository(),
      ).executer({ tenantId, commandeId, statut });

      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.id,
          action: "commande_extra.statut",
          cible: commande.id,
          ref: commande.ref,
          payload: { statut: commande.statut },
        }),
      );
    } catch (error) {
      if (error instanceof ErreurMetier) {
        return echecSaisie(donnees, error.message);
      }
      logErreur("extras.statut", error, { tenantId, commandeId });
      return echecSaisie(donnees, "inattendu", { statut: 500 });
    }

    retour("ok=statut");
  },
} satisfies Actions;
