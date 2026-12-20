import { error, redirect } from "@sveltejs/kit";
import { CompleterEtatDesLieux } from "@/application/use-cases/etat-des-lieux";
import {
  analyserEtatDesLieux,
  estBrouillon,
  type EtatDesLieux,
} from "@/domain/etat-des-lieux";
import { ErreurMetier } from "@/domain/erreurs";
import { ETATS_BIEN, LIBELLES_ETAT } from "@/domain/inventaire";
import { DrizzleEtatsDesLieuxRepository } from "@/infrastructure/db/repositories/etats-des-lieux-repository";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { DrizzleReservationRepository } from "@/infrastructure/db/repositories/reservation-repository";
import { withTenant } from "@/infrastructure/db/client";
import { auditLogs } from "@/infrastructure/db/schema";
import { formaterEuros } from "@/lib/format";
import { traductionsDetails } from "@/lib/i18n-details";
import { traductionsEtatsDesLieux } from "@/lib/i18n-etats-des-lieux";
import { logErreur } from "@/lib/logger";
import { echecSaisie } from "@/lib/server/saisie";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import type { Actions, PageServerLoad } from "./$types";
import { langueRequete } from "@/lib/server/langue";
import { traductionsNavigation } from "@/lib/i18n-nav";
import { formaterDateHeure } from "@/lib/i18n/formater";

export const load: PageServerLoad = async (event) => {
  const langue = langueRequete(event);
  const t = traductionsDetails(langue);
  const tEdl = traductionsEtatsDesLieux(langue);
  const tNav = traductionsNavigation(langue);
  const session = requireRole(event, ["admin", "hote"]);
  const tenantId = tenantIdDeSession(session);
  const etat = await new DrizzleEtatsDesLieuxRepository().trouverParId(
    tenantId,
    event.params.id,
  );
  if (!etat) error(404, tEdl.introuvable);

  const [logement, reservation] = await Promise.all([
    new DrizzleLogementRepository().trouverParId(tenantId, etat.logementId),
    etat.reservationId
      ? new DrizzleReservationRepository().trouverParId(
          tenantId,
          etat.reservationId,
        )
      : Promise.resolve(null),
  ]);
  const analyse = analyserEtatDesLieux(etat.lignes);

  return { tNav,
    t,
    etat: {
      id: etat.id,
      ref: etat.ref,
      type: etat.type,
      typeLabel: tEdl[etat.type],
      date: etat.date,
      notes: etat.notes || "—",
      notesValeur: etat.notes,
      createdAt: formaterDateHeure(etat.createdAt, langue, "short"),
    },
    brouillon: estBrouillon(etat),
    etats: ETATS_BIEN.map((valeur) => ({
      valeur,
      libelle: LIBELLES_ETAT[valeur],
    })),
    ok: event.url.searchParams.get("ok"),
    erreur: event.url.searchParams.get("erreur"),
    logement: logement
      ? { id: logement.id, nom: logement.nom, code: logement.code }
      : { id: etat.logementId, nom: tEdl.logementIntrouvable, code: "—" },
    reservation: reservation
      ? {
          ref: reservation.ref,
          clientNom: reservation.clientNom ?? null,
          debut: reservation.debut,
          fin: reservation.fin,
        }
      : null,
    lignes: etat.lignes.map((ligne) => ({
      qr: ligne.qr,
      libelle: ligne.libelle,
      etatReference: LIBELLES_ETAT[ligne.etatReference],
      etatConstate:
        ligne.etatConstate === null ? null : LIBELLES_ETAT[ligne.etatConstate],
      etatConstateValeur: ligne.etatConstate,
      manquant: ligne.manquant,
      commentaire: ligne.commentaire || "—",
      commentaireValeur: ligne.commentaire,
      prixReference:
        ligne.prixReferenceCentimes === null
          ? "—"
          : formaterEuros(ligne.prixReferenceCentimes),
    })),
    analyse: {
      manquants: analyse.manquants.length,
      degrades: analyse.degrades.length,
      coutRemplacement: formaterEuros(analyse.coutRemplacementCentimes),
    },
  };
};

export const actions: Actions = {
  completer: async (event) => {
    const langue = langueRequete(event);
    const tEdl = traductionsEtatsDesLieux(langue);
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const notes = String(donnees.get("notes") ?? "").trim();
    const nbLignes = Number.parseInt(
      String(donnees.get("nbLignes") ?? "0"),
      10,
    );
    const constats: Record<
      string,
      { etat: number | null; manquant: boolean; commentaire: string }
    > = {};

    for (let index = 0; index < nbLignes; index += 1) {
      const qr = String(donnees.get(`qr-${index}`) ?? "").trim();
      if (!qr) continue;
      const etatBrut = String(donnees.get(`etat-${index}`) ?? "").trim();
      constats[qr] = {
        etat: etatBrut === "" ? null : Number(etatBrut),
        manquant: donnees.get(`manquant-${index}`) !== null,
        commentaire: String(donnees.get(`commentaire-${index}`) ?? "").trim(),
      };
    }

    let resultat: EtatDesLieux | null = null;
    try {
      resultat = await new CompleterEtatDesLieux(
        new DrizzleEtatsDesLieuxRepository(),
      ).executer({
        tenantId,
        id: event.params.id,
        notes,
        constats,
      });
    } catch (erreur) {
      if (erreur instanceof ErreurMetier) {
        return echecSaisie(donnees, "constat");
      }
      logErreur("etats-des-lieux.completer", erreur, {
        tenantId,
        etatDesLieuxId: event.params.id,
      });
      return echecSaisie(donnees, "inattendu", { statut: 500 });
    }

    if (!resultat) error(404, tEdl.introuvable);

    await withTenant(tenantId, (tx) =>
      tx.insert(auditLogs).values({
        tenantId,
        qui: session.user.email,
        action: "etat_des_lieux.completer",
        cible: resultat.id,
        ref: resultat.ref,
        payload: {
          manquants: resultat.lignes.filter((ligne) => ligne.manquant).length,
          degrades: resultat.lignes.filter(
            (ligne) =>
              !ligne.manquant &&
              ligne.etatConstate !== null &&
              ligne.etatConstate < ligne.etatReference,
          ).length,
        },
      }),
    );

    redirect(303, `/hote/etats-des-lieux/${resultat.id}?ok=complet`);
  },
};
