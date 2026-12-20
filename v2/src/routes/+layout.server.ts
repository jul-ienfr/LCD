import type { LayoutServerLoad } from "./$types";
import { apparencePourRequete } from "@/lib/server/apparence";
import { langueRequeteDocument, langueRequetePublique } from "@/lib/server/langue";
import { traductionsConfirmation } from "@/lib/i18n-confirmation";
import { catalogueInvite } from "@/lib/i18n/catalogues/invite";
import { preferencesDepuis } from "@/lib/preferences";
import {
  lireConsentementRequete,
  suiviPourRequete,
} from "@/lib/server/suivi";

export const load: LayoutServerLoad = async (event) => {
  const { apparence, apercu } = await apparencePourRequete(event);
  const session = event.locals.session;
  const consentement = lireConsentementRequete(event);
  const langue = langueRequetePublique(event);
  const tConfirmation = traductionsConfirmation(langueRequeteDocument(event));
  // Textes de la racine (barre d'action, bandeaux, cookies) et libellés des
  // composants partagés (étapes, récapitulatif de prix, barre d'action) :
  // catalogue invite resolu cote serveur, pour les 18 locales du registre
  // (spec 010). Aucun composant n'importe de catalogue.
  const catalogue = catalogueInvite(langue);
  const tCommun = catalogue.commun;
  const tComposants = catalogue.composants;
  const tErreurs = catalogue.erreurs;

  return {
    apparence,
    apercu,
    langue,
    tConfirmation,
    tCommun,
    tComposants,
    tErreurs,
    // FR-043 : le mode, la densité et les notifications sont lus au plus tôt
    // pour que le serveur rende la page dans le bon rendu, sans clignotement.
    // Les préférences restent sur les cinq langues du staff : la sixième langue
    // publiée (FR-015) est portée par `langue`, pas par l'interface staff.
    preferences: preferencesDepuis(event.cookies),
    lite: event.cookies.get("lcd_lite") === "1",
    cookiesOk: consentement !== null,
    consentement,
    suivi: await suiviPourRequete(event),
    utilisateur: session
      ? {
          id: session.user.id,
          email: session.user.email,
          nom: session.user.name,
          role: session.user.role,
          tenantId: session.user.tenantId,
        }
      : null,
  };
};
