import { error, fail } from "@sveltejs/kit";
import { ChangerStatutFacture } from "@/application/use-cases/changer-statut-facture";
import { EmettreFactureElectronique } from "@/application/use-cases/emettre-facture-electronique";
import { EnregistrerPaiement } from "@/application/use-cases/enregistrer-paiement";
import { EnvoyerFacture } from "@/application/use-cases/envoyer-facture";
import { ObtenirParametresFiscaux } from "@/application/use-cases/parametres-fiscaux";
import { RembourserPaiement } from "@/application/use-cases/rembourser-paiement";
import { ErreurMetier } from "@/domain/erreurs";
import { mediateurDepuisEnv, mentionMediation } from "@/domain/mediation";
import {
  TRANSITIONS_FACTURE,
  type Facture,
  type StatutFacture,
} from "@/domain/facture";
import {
  montantRemboursable,
  resteAPayer,
  totalPaiements,
  totalRemboursements,
  type DetailsCrypto,
  type ModePaiement,
  type Paiement,
} from "@/domain/paiement";
import { chargerDocumentFacture } from "@/infrastructure/adapters/document-facture";
import { creerEmailSmtp } from "@/infrastructure/adapters/email-smtp";
import { creerPaiementStripe } from "@/infrastructure/adapters/paiement-stripe";
import { withTenant } from "@/infrastructure/db/client";
import { DrizzleFactureRepository } from "@/infrastructure/db/repositories/facture-repository";
import { DrizzleFacturationElectroniqueRepository } from "@/infrastructure/db/repositories/facturation-electronique-repository";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { DrizzlePaiementRepository } from "@/infrastructure/db/repositories/paiement-repository";
import { DrizzleParametresFiscauxRepository } from "@/infrastructure/db/repositories/parametres-fiscaux-repository";
import { DrizzleTenantRepository } from "@/infrastructure/db/repositories/tenant-repository";
import { auditLogs } from "@/infrastructure/db/schema";
import { emettreEvenement } from "@/lib/evenements";
import { env } from "@/lib/env";
import { creerTokenFacture } from "@/lib/facture-token";
import { centimesDepuisSaisie, formaterEuros } from "@/lib/format";
import { formaterMessage as tf } from "@/lib/i18n/message";
import { traductionsFactures } from "@/lib/i18n-factures";
import { logErreur } from "@/lib/logger";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import type { Actions, PageServerLoad } from "./$types";
import { langueRequete } from "@/lib/server/langue";
import { traductionsStatuts } from "@/lib/i18n-statuts";

const ROLES = ["admin", "hote", "comptable"] as const;
const STATUTS: StatutFacture[] = [
  "brouillon",
  "emise",
  "payee",
  "annulee",
];

function texte(donnees: FormData, nom: string): string {
  return String(donnees.get(nom) ?? "").trim();
}

/** État électronique affiché sur la fiche, dérivé de la facture. */
function resumeElectronique(facture: Facture) {
  const statutElectronique = facture.statutElectronique ?? "non_emise";
  return {
    statutElectronique,
    formatElectronique: facture.formatElectronique ?? null,
    fichierDisponible: Boolean(facture.fichierElectronique),
    tentatives: facture.electroniqueTentatives ?? 0,
    derniereErreur: facture.electroniqueDerniereErreur ?? null,
    peutEmettre:
      (facture.statut === "emise" || facture.statut === "payee") &&
      (statutElectronique === "non_emise" || statutElectronique === "echec"),
    peutRejouer: statutElectronique === "echec",
  };
}

export const load: PageServerLoad = async (event) => {
  const langue = langueRequete(event);
  const t = traductionsFactures(langue);
  const statuts = traductionsStatuts(langue);
  const session = requireRole(event, ROLES);
  const tenantId = tenantIdDeSession(session);
  const facture = await new DrizzleFactureRepository().trouver(
    tenantId,
    event.params.id,
  );
  if (!facture) error(404, t.factureIntrouvable);

  const [logement, fiscal, tenant, paiements] = await Promise.all([
    new DrizzleLogementRepository().trouverParId(tenantId, facture.logementId),
    new ObtenirParametresFiscaux(
      new DrizzleParametresFiscauxRepository(),
    ).executer(tenantId),
    new DrizzleTenantRepository().trouver(tenantId),
    new DrizzlePaiementRepository().listerParFacture(tenantId, facture.id),
  ]);

  const totalPaye = totalPaiements(paiements);
  const totalRembourse = totalRemboursements(paiements);
  const remboursementsParPaiement = new Map<string, Paiement[]>();
  for (const paiement of paiements) {
    if (paiement.type !== "remboursement" || !paiement.rembourseDe) continue;
    const liste = remboursementsParPaiement.get(paiement.rembourseDe) ?? [];
    liste.push(paiement);
    remboursementsParPaiement.set(paiement.rembourseDe, liste);
  }
  const reste =
    facture.statut === "payee"
      ? 0
      : resteAPayer(facture.montantTtcCentimes, paiements);
  const lienClient =
    facture.statut === "emise" || facture.statut === "payee"
      ? `${event.url.origin}/facture/${encodeURIComponent(
          creerTokenFacture({ tenantId, factureId: facture.id }),
        )}`
      : null;

  const electronique = resumeElectronique(facture);
  const libellesMode: Record<ModePaiement, string> = {
    virement: t.virement,
    cb: t.cb,
    especes: t.especes,
    cheque: t.cheque,
    stripe: t.stripe,
    crypto: t.crypto,
    autre: t.modeAutre,
  };

  return { statuts,
    t,
    facture: {
      id: facture.id,
      numero: facture.numero,
      statut: facture.statut,
      statutElectronique: electronique.statutElectronique,
      formatElectronique: electronique.formatElectronique,
      fichierElectronique: electronique.fichierDisponible,
      electroniqueTentatives: electronique.tentatives,
      electroniqueDerniereErreur: electronique.derniereErreur,
      dateEmission: facture.dateEmission,
      echeance: facture.echeance,
      clientNom: facture.clientNom,
      clientEmail: facture.clientEmail,
      notes: facture.notes,
      montantHtCentimes: facture.montantHtCentimes,
      tvaCentimes: facture.tvaCentimes,
      taxeSejourCentimes: facture.taxeSejourCentimes,
      montantTtcCentimes: facture.montantTtcCentimes,
      lignes: facture.lignes.map((ligne) => ({
        id: ligne.id,
        designation: ligne.designation,
        quantite: ligne.quantite,
        prixUnitaireCentimes: ligne.prixUnitaireCentimes,
        totalCentimes: ligne.totalCentimes,
      })),
    },
    tenant: {
      nom: tenant?.nom ?? "LCD Parc",
      siren: tenant?.siren ?? null,
      adresse: tenant?.adresse ?? logement?.adresse ?? null,
      mentionsLegales: fiscal.mentionsLegales ?? tenant?.mentionsLegales ?? null,
      mediation: mentionMediation(
        mediateurDepuisEnv({
          nom: env.MEDIATEUR_NOM,
          url: env.MEDIATEUR_URL,
          adresse: env.MEDIATEUR_ADRESSE,
        }),
      ),
    },
    paiements: paiements.map((paiement) => ({
      id: paiement.id,
      ref: paiement.ref,
      date: paiement.datePaiement,
      mode: libellesMode[paiement.mode],
      montantCentimes: paiement.montantCentimes,
      reference: paiement.reference,
      notes: paiement.notes,
      type: paiement.type ?? "paiement",
      motif: paiement.motif,
      rembourseDe: paiement.rembourseDe,
      remboursableCentimes:
        paiement.type === "remboursement"
          ? 0
          : montantRemboursable(
              paiement,
              remboursementsParPaiement.get(paiement.id) ?? [],
            ),
      crypto: paiement.mode === "crypto",
    })),
    totalPaye,
    totalRembourse,
    reste,
    resteFormate: formaterEuros(reste),
    aujourdHui: new Date().toISOString().slice(0, 10),
    lienClient,
    transitions: TRANSITIONS_FACTURE[facture.statut],
    refPaiement: crypto.randomUUID(),
    refRemboursement: crypto.randomUUID(),
    emailConfigured: env.EMAIL_ENABLED,
    peutEmettreElectronique: electronique.peutEmettre,
    peutRejouerElectronique: electronique.peutRejouer,
  };
};

export const actions = {
  statut: async (event) => {
    const session = requireRole(event, ROLES);
    const tenantId = tenantIdDeSession(session);
    const langue = langueRequete(event);
    const t = traductionsFactures(langue);
    const statuts = traductionsStatuts(langue);
    const donnees = await event.request.formData();
    const factureId = texte(donnees, "factureId");
    const statut = texte(donnees, "statut") as StatutFacture;
    if (!STATUTS.includes(statut)) return fail(400, { message: t.erreurStatut });

    try {
      const facture = await new ChangerStatutFacture(
        new DrizzleFactureRepository(),
      ).executer({ tenantId, factureId, statut });
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "facture.statut",
          cible: facture.id,
          ref: facture.numero,
          payload: { statut: facture.statut },
        }),
      );
      return {
        ok: true,
        message: tf(
          t.statutMisAJour,
          { statut: statuts[facture.statut] ?? facture.statut },
          langue,
        ),
      };
    } catch (error) {
      if (error instanceof ErreurMetier) return fail(400, { message: error.message });
      logErreur("factures.statut", error, { tenantId, factureId });
      return fail(500, { message: t.erreurInattendueCourt });
    }
  },

  paiement: async (event) => {
    const session = requireRole(event, ROLES);
    const tenantId = tenantIdDeSession(session);
    const langue = langueRequete(event);
    const t = traductionsFactures(langue);
    const donnees = await event.request.formData();
    const factureId = texte(donnees, "factureId");
    const montantCentimes = centimesDepuisSaisie(
      texte(donnees, "montantEuros"),
    );
    if (!montantCentimes || montantCentimes <= 0) {
      return fail(400, { message: t.erreurMontantPaiement });
    }

    const mode = (texte(donnees, "mode") || "virement") as ModePaiement;
    const datePaiement = texte(donnees, "datePaiement");
    const detailsCrypto: DetailsCrypto | null =
      mode === "crypto"
        ? {
            fournisseur: "btcpay",
            actif: (texte(donnees, "cryptoActif") || "BTC") as DetailsCrypto["actif"],
            reseau: (texte(donnees, "cryptoReseau") || "bitcoin") as DetailsCrypto["reseau"],
            montantCrypto: texte(donnees, "cryptoMontant"),
            tauxEur: texte(donnees, "cryptoTauxEur"),
            dateTaux: datePaiement,
            sourceTaux: "manuel",
            txid: texte(donnees, "cryptoTxid") || null,
            adresse: null,
            confirmations: 1,
            statut: "confirme",
            fraisReseauCentimes: 0,
          }
        : null;

    try {
      const resultat = await new EnregistrerPaiement(
        new DrizzlePaiementRepository(),
        new DrizzleFactureRepository(),
      ).executer({
        tenantId,
        factureId,
        ref: texte(donnees, "ref") || crypto.randomUUID(),
        montantCentimes,
        mode,
        fournisseur:
          mode === "crypto" ? "btcpay" : mode === "stripe" ? "stripe" : "manuel",
        crypto: detailsCrypto,
        datePaiement,
        reference: texte(donnees, "reference"),
        notes: texte(donnees, "notes"),
      });

      if (resultat.cree) {
        await withTenant(tenantId, (tx) =>
          tx.insert(auditLogs).values({
            tenantId,
            qui: session.user.email,
            action: "paiement.creer",
            cible: resultat.paiement.id,
            ref: resultat.paiement.ref,
            payload: {
              factureId,
              montantCentimes: resultat.paiement.montantCentimes,
              mode: resultat.paiement.mode,
              resteCentimes: resultat.resteCentimes,
            },
          }),
        );
        await emettreEvenement(tenantId, "paiement.created", {
          factureId,
          paiementId: resultat.paiement.id,
          montantCentimes: resultat.paiement.montantCentimes,
          mode: resultat.paiement.mode,
          resteCentimes: resultat.resteCentimes,
        });
      }

      return {
        ok: true,
        message: resultat.cree
          ? tf(
              t.paiementEnregistre,
              { montant: formaterEuros(resultat.paiement.montantCentimes) },
              langue,
            )
          : t.paiementDejaEnregistre,
      };
    } catch (error) {
      if (error instanceof ErreurMetier) return fail(400, { message: error.message });
      logErreur("factures.paiement", error, { tenantId, factureId });
      return fail(500, { message: t.erreurInattendue });
    }
  },

  rembourser: async (event) => {
    const session = requireRole(event, ROLES);
    const tenantId = tenantIdDeSession(session);
    const langue = langueRequete(event);
    const t = traductionsFactures(langue);
    const donnees = await event.request.formData();
    const factureId = texte(donnees, "factureId");
    const paiementId = texte(donnees, "paiementId");
    const montantCentimes = centimesDepuisSaisie(
      texte(donnees, "montantRemboursementEuros"),
    );
    if (!montantCentimes || montantCentimes <= 0) {
      return fail(400, { message: t.erreurMontantRemboursement });
    }
    const motif = texte(donnees, "motifRemboursement");
    if (motif.length < 2) {
      return fail(400, { message: t.erreurMotifRemboursement });
    }
    const ref =
      texte(donnees, "refRemboursement") || `remb-${crypto.randomUUID()}`;

    try {
      const port = env.STRIPE_SECRET_KEY ? creerPaiementStripe() : undefined;
      const resultat = await new RembourserPaiement(
        new DrizzlePaiementRepository(),
        port,
      ).executer({
        tenantId,
        paiementId,
        montantCentimes,
        ref,
        motif,
      });

      if (!resultat.dejaRembourse) {
        await withTenant(tenantId, (tx) =>
          tx.insert(auditLogs).values({
            tenantId,
            qui: session.user.email,
            action: "paiement.remboursement",
            cible: resultat.remboursement.id,
            ref: resultat.remboursement.ref,
            payload: {
              factureId,
              paiementId,
              montantCentimes: resultat.remboursement.montantCentimes,
              motif,
            },
          }),
        );
      }

      return {
        ok: true,
        message: resultat.dejaRembourse
          ? t.remboursementDejaEnregistre
          : tf(
              t.remboursementEnregistre,
              { montant: formaterEuros(resultat.remboursement.montantCentimes) },
              langue,
            ),
      };
    } catch (error) {
      if (error instanceof ErreurMetier) {
        return fail(400, { message: error.message });
      }
      logErreur("factures.rembourser", error, { tenantId, factureId });
      return fail(500, { message: t.remboursementEchecDetail });
    }
  },

  envoyer: async (event) => {
    const session = requireRole(event, ROLES);
    const tenantId = tenantIdDeSession(session);
    const langue = langueRequete(event);
    const t = traductionsFactures(langue);
    const donnees = await event.request.formData();
    const factureId = texte(donnees, "factureId");
    const relance = donnees.get("type") === "relance";

    try {
      const document = await chargerDocumentFacture(tenantId, factureId);
      if (!document) return fail(404, { message: t.factureIntrouvable });
      const resultat = await new EnvoyerFacture(
        new DrizzleFactureRepository(),
        new DrizzleTenantRepository(),
        creerEmailSmtp(),
      ).executer({
        tenantId,
        factureId,
        baseUrl: env.APP_URL,
        email: texte(donnees, "email"),
        type: relance ? "relance" : "envoi",
        pieceJointe: {
          filename: `${document.facture.numero}.pdf`,
          content: document.pdf,
          contentType: "application/pdf",
        },
      });

      try {
        await withTenant(tenantId, (tx) =>
          tx.insert(auditLogs).values({
            tenantId,
            qui: session.user.email,
            action: relance ? "facture.relance" : "facture.email",
            cible: factureId,
            ref: resultat.destinataire,
            payload: {},
          }),
        );
      } catch (erreurAudit) {
        logErreur("factures.envoyer.audit", erreurAudit, { tenantId, factureId });
      }
      return {
        ok: true,
        message: tf(
          relance ? t.envoiRelanceOk : t.envoiFactureOk,
          { destinataire: resultat.destinataire },
          langue,
        ),
      };
    } catch (error) {
      if (error instanceof ErreurMetier) return fail(400, { message: error.message });
      logErreur("factures.envoyer", error, { tenantId, factureId });
      return fail(500, { message: t.envoiEchec });
    }
  },

  /** Émission électronique intégrée au SaaS (spec 011, FR-013). */
  emettreElectronique: async (event) => {
    const session = requireRole(event, ROLES);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const factureId = texte(donnees, "factureId");
    const langue = langueRequete(event);
    const t = traductionsFactures(langue);
    const mediation = mentionMediation(
      mediateurDepuisEnv({
        nom: env.MEDIATEUR_NOM,
        url: env.MEDIATEUR_URL,
        adresse: env.MEDIATEUR_ADRESSE,
      }),
    );
    try {
      const facture = await new EmettreFactureElectronique(
        new DrizzleFactureRepository(),
        new DrizzleFacturationElectroniqueRepository(),
        new DrizzleLogementRepository(),
        new DrizzleTenantRepository(),
        new DrizzleParametresFiscauxRepository(),
      ).executer({ tenantId, factureId, mediation });
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "facture.electronique.emettre",
          cible: facture.id,
          ref: facture.numero,
          payload: { format: facture.formatElectronique ?? null },
        }),
      );
      return {
        ok: true,
        message: tf(t.feOk, { format: facture.formatElectronique ?? "" }, langue),
      };
    } catch (erreur) {
      if (erreur instanceof ErreurMetier) {
        try {
          await withTenant(tenantId, (tx) =>
            tx.insert(auditLogs).values({
              tenantId,
              qui: session.user.email,
              action: "facture.electronique.echec",
              cible: factureId,
              payload: { code: erreur.code },
            }),
          );
        } catch (erreurAudit) {
          logErreur("factures.electronique.audit", erreurAudit, { tenantId, factureId });
        }
        return fail(400, {
          ok: false,
          message: tf(t.feErreur, { raison: erreur.message }, langue),
        });
      }
      logErreur("factures.electronique", erreur, { tenantId, factureId });
      return fail(500, {
        ok: false,
        message: tf(t.feErreur, { raison: t.raisonInattendu }, langue),
      });
    }
  },
} satisfies Actions;
