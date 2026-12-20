import { isRedirect, redirect } from "@sveltejs/kit";
import { filtrerParPerimetre, exigerGestionLogement } from "@/domain/perimetre";
import {
  EnregistrerPhrase,
  InstallerPhrasesDefaut,
  SupprimerPhrase,
} from "@/application/use-cases/phrase";
import { ErreurMetier } from "@/domain/erreurs";
import {
  appliquerVariables,
  PHRASES_DEFAUT,
  type VariablesPhrase,
} from "@/domain/phrase";
import { withTenant } from "@/infrastructure/db/client";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { DrizzlePhrasesRepository } from "@/infrastructure/db/repositories/phrases-repository";
import { auditLogs } from "@/infrastructure/db/schema";
import { logErreur } from "@/lib/logger";
import { echecSaisie } from "@/lib/server/saisie";
import { exigerConfirmation } from "@/lib/server/confirmation";
import { perimetreDeSession } from "@/lib/server/perimetre";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import type { Actions, PageServerLoad } from "./$types";
import { langueRequete } from "@/lib/server/langue";
import { traductionsPhrases } from "@/lib/i18n-phrases";
import { traductionsCommunication } from "@/lib/i18n-communication";

const EXEMPLE = {
  debut: "01/12/2026",
  fin: "05/12/2026",
  heure: "15:00",
};

function texte(donnees: FormData, nom: string): string {
  return String(donnees.get(nom) ?? "");
}

function retour(logementId: string, suffixe: string): never {
  redirect(
    303,
    `/hote/phrases?logement=${encodeURIComponent(logementId)}&${suffixe}`,
  );
}

export const load: PageServerLoad = async (event) => {
  const langue = langueRequete(event);

  const t = traductionsPhrases(langue);
  const tCommunication = traductionsCommunication(langue);
  const session = requireRole(event, ["admin", "hote"]);
  const tenantId = tenantIdDeSession(session);
  const logements = filtrerParPerimetre(
      await perimetreDeSession(session, tenantId),
      await new DrizzleLogementRepository().listerParTenant(tenantId),
    );
  const logement =
    logements.find(
      (entree) => entree.id === event.url.searchParams.get("logement"),
    ) ?? logements[0];

  if (!logement) {
    return { t,
      langue,
      vide: true,
      logements: [],
      logement: null,
      ref: `phrase-${crypto.randomUUID()}`,
      phrases: [],
      enEdition: null,
      modeles: [],
      exemple: {
        ...EXEMPLE,
        voyageur: tCommunication.aVoyageurPlaceholder,
        logement: t.exempleLogement,
      },
      ok: event.url.searchParams.get("ok"),
      erreur: event.url.searchParams.get("erreur"),
    };
  }

  const phrases = await new DrizzlePhrasesRepository().listerParLogement(
    tenantId,
    logement.id,
  );
  const enEdition = phrases.find(
    (phrase) => phrase.id === event.url.searchParams.get("phrase"),
  );
  const exemple: VariablesPhrase = {
    ...EXEMPLE,
    voyageur: tCommunication.aVoyageurPlaceholder,
    logement: logement.nom,
  };

  return { t,
    langue,
    vide: false,
    logements: logements.map((entree) => ({
      id: entree.id,
      nom: entree.nom,
    })),
    logement: { id: logement.id, nom: logement.nom },
    ref: `phrase-${crypto.randomUUID()}`,
    phrases: phrases.map((phrase) => ({
      id: phrase.id,
      ref: phrase.ref,
      categorie: phrase.categorie,
      titre: phrase.titre,
      contenu: phrase.contenu,
      apercu: appliquerVariables(phrase.contenu, exemple),
    })),
    enEdition: enEdition
      ? {
          id: enEdition.id,
          ref: enEdition.ref,
          categorie: enEdition.categorie,
          titre: enEdition.titre,
          contenu: enEdition.contenu,
        }
      : null,
    modeles: PHRASES_DEFAUT.map((modele) => ({
      code: modele.code,
      categorie: modele.categorie,
      titre: modele.titre,
      apercu: appliquerVariables(modele.contenu, exemple),
    })),
    exemple,
    ok: event.url.searchParams.get("ok"),
    erreur: event.url.searchParams.get("erreur"),
  };
};

export const actions = {
  enregistrer: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const logementId = texte(donnees, "logementId");
    const id = texte(donnees, "id").trim();
    let phraseRef = "";

    try {
      exigerGestionLogement(
        await perimetreDeSession(session, tenantId),
        logementId,
      );
      const phrase = await new EnregistrerPhrase(
        new DrizzlePhrasesRepository(),
      ).executer({
        tenantId,
        logementId,
        id: id || undefined,
        ref: texte(donnees, "ref"),
        categorie: texte(donnees, "categorie"),
        titre: texte(donnees, "titre"),
        contenu: texte(donnees, "contenu"),
      });
      phraseRef = phrase.ref;

      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.id,
          action: "phrase.enregistrer",
          cible: phrase.id,
          ref: phrase.ref,
          payload: { categorie: phrase.categorie, logementId },
        }),
      );
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (error instanceof ErreurMetier) {
        return echecSaisie(donnees, error.message);
      }
      logErreur("phrases.enregistrer", error, { tenantId });
      return echecSaisie(donnees, "inattendu", { statut: 500 });
    }

    retour(logementId, `ok=enregistre&ref=${encodeURIComponent(phraseRef)}`);
  },

  supprimer: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const logementId = texte(donnees, "logementId");
    const id = texte(donnees, "id");
    // Deux étapes (FR-039) : sans `confirmation`, rien n'est supprimé.
    exigerConfirmation(donnees, {
      action: "supprimer",
      retour: "/hote/phrases",
      cible: id,
      parametres: { logement: logementId },
    });

    try {
      exigerGestionLogement(
        await perimetreDeSession(session, tenantId),
        logementId,
      );
      await new SupprimerPhrase(new DrizzlePhrasesRepository()).executer(
        tenantId,
        id,
      );
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.id,
          action: "phrase.supprimer",
          cible: id,
          payload: { logementId },
        }),
      );
    } catch (error) {
      if (isRedirect(error)) throw error;
      logErreur("phrases.supprimer", error, { tenantId, cible: id });
      return echecSaisie(donnees, "inattendu", { statut: 500 });
    }

    retour(logementId, "ok=supprime");
  },

  installer: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const logementId = texte(donnees, "logementId");
    let nombre = 0;

    try {
      exigerGestionLogement(
        await perimetreDeSession(session, tenantId),
        logementId,
      );
      const creees = await new InstallerPhrasesDefaut(
        new DrizzlePhrasesRepository(),
      ).executer({ tenantId, logementId });
      nombre = creees.length;

      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.id,
          action: "phrase.installer_modeles",
          cible: logementId,
          payload: { nombre },
        }),
      );
    } catch (error) {
      if (isRedirect(error)) throw error;
      logErreur("phrases.installer", error, { tenantId });
      return echecSaisie(donnees, "inattendu", { statut: 500 });
    }

    retour(logementId, "ok=modeles");
  },
} satisfies Actions;
