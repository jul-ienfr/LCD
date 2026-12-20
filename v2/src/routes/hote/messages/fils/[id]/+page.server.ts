import { error, fail, redirect } from "@sveltejs/kit";
import { AjouterPieceJointe } from "@/application/use-cases/ajouter-piece-jointe";
import { EnvoyerMessageFil } from "@/application/use-cases/envoyer-message";
import { RedigerBrouillonFil } from "@/application/use-cases/rediger-brouillon-fil";
import { TraduireMessageFil } from "@/application/use-cases/traduire-message-fil";
import { lireConfigurationAssistant } from "@/application/use-cases/configuration-assistant";
import { creerLlmProvider, llmConfigured } from "@/infrastructure/adapters/llm-provider";
import { TraducteurLlm } from "@/infrastructure/adapters/traducteur-llm";
import {
  INTENTIONS_ASSISTANT,
  LIBELLES_INTENTION,
  LIBELLES_TON,
  TONS_ASSISTANT,
} from "@/domain/assistant";
import { ErreurMetier } from "@/domain/erreurs";
import {
  appliquerOptout,
  canalValide,
  type ConsentementsFil,
} from "@/domain/fil-voyageur";
import {
  fenetreServiceOuverte,
  heuresFenetreRestantes,
} from "@/domain/message-canal";
import { creerGenerateurBrouillon } from "@/infrastructure/adapters/generateur-brouillon";
import { withTenant } from "@/infrastructure/db/client";
import { DrizzleConsommationsAssistantRepository } from "@/infrastructure/db/repositories/consommations-assistant-repository";
import { DrizzleFilsVoyageurRepository } from "@/infrastructure/db/repositories/fils-voyageur-repository";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { DrizzleMessagesCanalRepository } from "@/infrastructure/db/repositories/messages-canal-repository";
import { DrizzleParametresSiteRepository } from "@/infrastructure/db/repositories/parametres-site-repository";
import { auditLogs } from "@/infrastructure/db/schema";
import { traductionsFils } from "@/lib/i18n-fils";
import { logErreur } from "@/lib/logger";
import { env } from "@/lib/env";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import { stockageFichiers } from "@/lib/server/stockage";
import { creerCanalMessage } from "@/infrastructure/adapters/canal-message";
import { creerEmailSmtp } from "@/infrastructure/adapters/email-smtp";
import { creerSmsBrevo, smsConfigured } from "@/infrastructure/adapters/sms-brevo";
import { creerWhatsAppCloud, whatsappConfigured } from "@/infrastructure/adapters/whatsapp-cloud";
import type { Actions, PageServerLoad } from "./$types";
import { langueRequete } from "@/lib/server/langue";
import { messageFils } from "@/lib/i18n-fils";
import { traductionsStatuts } from "@/lib/i18n-statuts";

function texte(donnees: FormData, nom: string): string {
  return String(donnees.get(nom) ?? "").trim();
}

const OK: Record<string, string> = {
  messageEnvoye: "messageEnvoye",
  pieceJointeAjoutee: "pieceJointeAjoutee",
  optoutFait: "optoutFait",
  brouillonAssistant: "brouillonAssistant",
};

function canalMessage() {
  const depuis = /<([^>]+)>/.exec(env.EMAIL_FROM);
  return creerCanalMessage({
    email: env.EMAIL_ENABLED ? creerEmailSmtp() : null,
    sms: smsConfigured() ? creerSmsBrevo() : null,
    whatsapp: whatsappConfigured() ? creerWhatsAppCloud() : null,
    expediteurEmail: depuis ? depuis[1]!.trim() : null,
  });
}

export const load: PageServerLoad = async (event) => {
  const langue = langueRequete(event);
  const t = traductionsFils(langue);

  const statuts = traductionsStatuts(langue);
  const session = requireRole(event, ["admin", "hote", "operateur"]);
  const tenantId = tenantIdDeSession(session);
  const depot = new DrizzleFilsVoyageurRepository();
  const fil = await depot.trouverParId(tenantId, event.params.id);
  if (!fil) throw error(404, "Fil introuvable.");

  // L'inbox fusionne les messages programmés (`messages_voyageur`) et les
  // messages entrants des canaux (`messages_canal`), triés par date.
  const depotCanal = new DrizzleMessagesCanalRepository();
  const entrants = await depotCanal.listerParFil(tenantId, fil.id);
  const messages = [
    ...(await depot.listerMessages(tenantId, fil.id)),
    ...entrants.map((message) => ({
      id: message.id,
      tenantId: message.tenantId,
      filId: message.filId,
      ref: `canal-${message.id}`,
      canal: message.canal,
      sens: message.sens,
      contenu: message.contenu,
      destinataire: message.destinataire,
      expediteur: message.expediteur,
      externalId: message.externalId,
      statut: message.statut,
      envoyeAt: message.recuLe,
      luAt: message.luAt,
      createdAt: message.recuLe,
    })),
  ].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );
  // FR-027 : une requête pour toutes les pièces jointes du fil.
  const piecesParMessage = await depot.listerPiecesJointesParMessages(
    tenantId,
    messages.map((message) => message.id),
  );
  const pieces = messages.map((message) => ({
    messageId: message.id,
    elements: piecesParMessage.get(message.id) ?? [],
  }));
  const dernierEntrantWhatsApp = await depotCanal.dernierEntrantLe(
    tenantId,
    fil.id,
    "whatsapp",
  );
  const fenetreWhatsApp = {
    ouverte: fenetreServiceOuverte(dernierEntrantWhatsApp),
    heuresRestantes: heuresFenetreRestantes(dernierEntrantWhatsApp),
  };
  const modeleWhatsApp = {
    nom: env.WHATSAPP_TEMPLATE_NAME,
    langue: env.WHATSAPP_TEMPLATE_LANGUE,
  };
  // Ouvrir le fil vaut lecture : les badges de non-lus se vident, quel que
  // soit le canal d'origine.
  await Promise.all([
    depot.marquerMessagesLus(tenantId, fil.id),
    depotCanal.marquerLus(tenantId, fil.id),
  ]);
  const logement = fil.logementId
    ? await new DrizzleLogementRepository().trouverParId(tenantId, fil.logementId)
    : null;
  const configuration = await lireConfigurationAssistant(
    new DrizzleParametresSiteRepository(),
  );

  return { statuts,
    t,
    fil,
    logement: logement ? { id: logement.id, nom: logement.nom } : null,
    messages,
    pieces,
    fenetreWhatsApp,
    modeleWhatsApp,
    envoiActif: env.MESSAGES_AUTO_ENABLED,
    assistantActif: configuration.actif,
    traductionActive: env.TRADUCTION_ENABLED && llmConfigured(),
    langueInterface: langue,
    intentions: INTENTIONS_ASSISTANT.map((valeur) => ({
      valeur,
      libelle: LIBELLES_INTENTION[valeur],
    })),
    tons: TONS_ASSISTANT.map((valeur) => ({
      valeur,
      libelle: LIBELLES_TON[valeur],
    })),
    ok: OK[event.url.searchParams.get("ok") ?? ""] ?? null,
    okMessage: (() => { const code = OK[event.url.searchParams.get("ok") ?? ""]; return code ? messageFils(t, code) : null; })(),
  };
};

export const actions: Actions = {
  repondre: async (event) => {
    const session = requireRole(event, ["admin", "hote", "operateur"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const filId = event.params.id;
    const canal = texte(donnees, "canal") || "email";
    const contenu = texte(donnees, "contenu");
    const sujet = texte(donnees, "sujet");
    const ref = texte(donnees, "ref") || `MSG-${Date.now()}`;
    const brouillonId = texte(donnees, "brouillonId");
    const modeleDemande = texte(donnees, "modele") === "1";

    if (!canalValide(canal)) {
      return fail(400, { erreur: "Canal inconnu." });
    }

    const depot = new DrizzleFilsVoyageurRepository();
    const envoyer = new EnvoyerMessageFil(
      depot,
      canalMessage(),
      new DrizzleMessagesCanalRepository(),
    );
    const expediteur = session.user?.email ?? null;
    const modele = modeleDemande
      ? {
          nom: env.WHATSAPP_TEMPLATE_NAME,
          langue: env.WHATSAPP_TEMPLATE_LANGUE,
          parametres: [contenu],
        }
      : null;
    try {
      const resultat = brouillonId
        ? await envoyer.envoyerBrouillon({
            tenantId,
            filId,
            messageId: brouillonId,
            expediteur,
            modele,
          })
        : await envoyer.executer({
            tenantId,
            filId,
            ref,
            canal,
            contenu,
            ...(sujet ? { sujet } : {}),
            expediteur,
            modele,
          });
      await withTenant(tenantId, async (tx) => {
        await tx.insert(auditLogs).values({
          tenantId,
          qui: session.user?.email ?? "inconnu",
          action: brouillonId ? "fil.envoyer-brouillon" : "fil.repondre",
          cible: filId,
          payload: { canal, messageId: resultat.message.id, ref },
        });
      });
      redirect(303, `/hote/messages/fils/${filId}?ok=messageEnvoye`);
    } catch (erreur) {
      if (erreur instanceof ErreurMetier) {
        logErreur("fils.repondre", erreur, { filId, canal });
        return fail(400, { erreur: erreur.message });
      }
      throw erreur;
    }
  },

  pieceJointe: async (event) => {
    const session = requireRole(event, ["admin", "hote", "operateur"]);
    const tenantId = tenantIdDeSession(session);
    const t = traductionsFils(langueRequete(event));
    const donnees = await event.request.formData();
    const messageId = texte(donnees, "messageId");
    const fichier = donnees.get("fichier");
    if (!(fichier instanceof File) || fichier.size === 0) {
      return fail(400, { erreur: t.aucunFichierRecu });
    }
    const ajouter = new AjouterPieceJointe(
      new DrizzleFilsVoyageurRepository(),
      stockageFichiers(),
    );
    try {
      const piece = await ajouter.executer({
        tenantId,
        messageId,
        nomFichier: fichier.name,
        contentType: fichier.type,
        octets: new Uint8Array(await fichier.arrayBuffer()),
      });
      await withTenant(tenantId, async (tx) => {
        await tx.insert(auditLogs).values({
          tenantId,
          qui: session.user?.email ?? "inconnu",
          action: "fil.piece-jointe",
          cible: piece.messageId,
          payload: { nomFichier: piece.nomFichier, taille: piece.tailleOctets },
        });
      });
    } catch (erreur) {
      if (erreur instanceof ErreurMetier) {
        return fail(400, { erreur: erreur.message });
      }
      throw erreur;
    }
    redirect(303, `/hote/messages/fils/${event.params.id}?ok=pieceJointeAjoutee`);
  },

  assistant: async (event) => {
    const session = requireRole(event, ["admin", "hote", "operateur"]);
    const tenantId = tenantIdDeSession(session);
    const t = traductionsFils(langueRequete(event));
    const donnees = await event.request.formData();
    const filId = event.params.id;
    const intention = texte(donnees, "intention");
    const ton = texte(donnees, "ton");
    const canal = texte(donnees, "canal") || "email";
    const details = texte(donnees, "details");

    const configuration = await lireConfigurationAssistant(
      new DrizzleParametresSiteRepository(),
    );
    if (!configuration.actif) {
      return fail(400, { erreur: t.assistantDesactive });
    }

    try {
      const resultat = await new RedigerBrouillonFil(
        creerGenerateurBrouillon({
          modeleStandard: configuration.modeleStandard,
          modelePremium: configuration.modelePremium,
        }),
        new DrizzleFilsVoyageurRepository(),
        new DrizzleLogementRepository(),
        new DrizzleConsommationsAssistantRepository(),
      ).executer({
        tenantId,
        filId,
        intention,
        ton,
        canal,
        details,
      });
      await withTenant(tenantId, async (tx) => {
        await tx.insert(auditLogs).values({
          tenantId,
          qui: session.user?.email ?? "inconnu",
          action: "assistant.fil",
          cible: filId,
          ref: resultat.message.ref,
          payload: {
            messageId: resultat.message.id,
            intention,
            ton,
            canal,
            modele: resultat.modele,
            coutEstimeCentimes: resultat.coutEstimeCentimes,
          },
        });
      });
    } catch (erreur) {
      if (erreur instanceof ErreurMetier) {
        logErreur("fils.assistant", erreur, { filId, intention, ton, canal });
        return fail(400, { erreur: erreur.message });
      }
      throw erreur;
    }
    redirect(
      303,
      `/hote/messages/fils/${filId}?ok=brouillonAssistant`,
    );
  },

  traduire: async (event) => {
    const session = requireRole(event, ["admin", "hote", "operateur"]);
    const tenantId = tenantIdDeSession(session);
    const langue = langueRequete(event);
    const t = traductionsFils(langue);
    if (!env.TRADUCTION_ENABLED || !llmConfigured()) {
      return fail(400, { erreur: t.traductionNonConfiguree });
    }
    const donnees = await event.request.formData();
    const messageId = texte(donnees, "messageId");
    const vers = texte(donnees, "vers") || langue;
    try {
      const resultat = await new TraduireMessageFil(
        new DrizzleFilsVoyageurRepository(),
        new TraducteurLlm(creerLlmProvider()),
      ).executerMessage({
        tenantId,
        filId: event.params.id,
        messageId,
        vers,
      });
      await withTenant(tenantId, async (tx) => {
        await tx.insert(auditLogs).values({
          tenantId,
          qui: session.user?.email ?? "inconnu",
          action: "assistant.traduction",
          cible: messageId,
          payload: {
            sens: "entrant",
            langueSource: resultat.langueSource,
            langueCible: resultat.langueCible,
            modele: resultat.modele,
          },
        });
      });
      return { traduction: resultat, contenu: null, erreur: null };
    } catch (erreur) {
      if (erreur instanceof ErreurMetier) {
        logErreur("fils.traduire", erreur, { messageId, vers });
        return fail(400, { erreur: erreur.message });
      }
      throw erreur;
    }
  },

  traduireReponse: async (event) => {
    const session = requireRole(event, ["admin", "hote", "operateur"]);
    const tenantId = tenantIdDeSession(session);
    const langue = langueRequete(event);
    const t = traductionsFils(langue);
    if (!env.TRADUCTION_ENABLED || !llmConfigured()) {
      return fail(400, { erreur: t.traductionNonConfiguree });
    }
    const donnees = await event.request.formData();
    const contenu = texte(donnees, "contenu");
    const de = langue;
    try {
      const resultat = await new TraduireMessageFil(
        new DrizzleFilsVoyageurRepository(),
        new TraducteurLlm(creerLlmProvider()),
      ).executerBrouillon({
        tenantId,
        filId: event.params.id,
        texte: contenu,
        de,
      });
      await withTenant(tenantId, async (tx) => {
        await tx.insert(auditLogs).values({
          tenantId,
          qui: session.user?.email ?? "inconnu",
          action: "assistant.traduction",
          cible: event.params.id,
          payload: {
            sens: "sortant",
            langueSource: resultat.langueSource,
            langueCible: resultat.langueCible,
            modele: resultat.modele,
          },
        });
      });
      return {
        traductionReponse: resultat,
        contenu,
        erreur: null,
      };
    } catch (erreur) {
      if (erreur instanceof ErreurMetier) {
        logErreur("fils.traduireReponse", erreur, {});
        return fail(400, { erreur: erreur.message, contenu });
      }
      throw erreur;
    }
  },

  consentement: async (event) => {
    const session = requireRole(event, ["admin", "hote", "operateur"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const filId = event.params.id;
    const canal = texte(donnees, "canal") === "whatsapp" ? "whatsapp" : "sms";
    const valeur = texte(donnees, "valeur");
    const depot = new DrizzleFilsVoyageurRepository();
    const fil = await depot.trouverParId(tenantId, filId);
    if (!fil) throw error(404, "Fil introuvable.");
    const consentements: ConsentementsFil =
      valeur === "accorde"
        ? { ...fil.consentements, [canal]: true }
        : appliquerOptout(fil.consentements, canal);
    await depot.mettreAJour(tenantId, filId, { consentements });
    await withTenant(tenantId, async (tx) => {
      await tx.insert(auditLogs).values({
        tenantId,
        qui: session.user?.email ?? "inconnu",
        action: "fil.consentement",
        cible: filId,
        payload: { canal, valeur },
      });
    });
    redirect(303, `/hote/messages/fils/${filId}?ok=optoutFait`);
  },
};
