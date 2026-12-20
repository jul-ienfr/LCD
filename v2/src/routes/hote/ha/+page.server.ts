/**
 * /hote/ha — contrôle du Home Assistant d'un logement (spec 008, T030).
 *
 * Ce que cet écran montre : le DERNIER ÉTAT CONNU de chaque cible déclarée,
 * avec son âge. Ce qu'il ne prétend pas : que cet état est actuel. Le logement
 * se pilote aussi depuis la box, donc une valeur ici a toujours un retard.
 *
 * Le profil est déduit du rôle de session, jamais d'un paramètre d'URL : un
 * gestionnaire ne peut pas se présenter comme administrateur.
 */

import { isRedirect } from "@sveltejs/kit";
import { filtrerParPerimetre, exigerGestionLogement } from "@/domain/perimetre";
import { CAPACITES_PAR_DEFAUT } from "@/domain/ha/capacites";
import { cacheEtatsHa } from "@/domain/ha/cache-etats";
import { etatAffichable } from "@/domain/ha/fraicheur";
import {
  etatsFraisPourLogement,
  fusionnerEtatsFrais,
} from "@/lib/server/etats-ha-affichage";
import { DrizzleDroitsHaRepository } from "@/infrastructure/db/repositories/droits-ha-repository";
import { DrizzleEtatsHaRepository } from "@/infrastructure/db/repositories/etats-ha-repository";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { logErreur } from "@/lib/logger";
import { formaterAge, traductionsHa } from "@/lib/i18n-ha";
import { langueRequete } from "@/lib/server/langue";
import { commanderDepuisLcd } from "@/lib/server/service-commande-ha";
import { profilHaDepuisRole } from "@/lib/server/profil-ha";
import { perimetreDeSession } from "@/lib/server/perimetre";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import { resoudreBoxDuLogement } from "@/lib/server/sites-config";
import type { Actions, PageServerLoad } from "./$types";

function texte(donnees: FormData, nom: string): string {
  return String(donnees.get(nom) ?? "").trim();
}

/** Rôle de session → profil HA, résolu par la table unique de `profil-ha`. */

export const load: PageServerLoad = async (event) => {
  const session = requireRole(event, ["admin", "hote"]);
  const tenantId = tenantIdDeSession(session);
  const langue = langueRequete(event);
  const d = traductionsHa(langue);

  const logements = filtrerParPerimetre(
      await perimetreDeSession(session, tenantId),
      await new DrizzleLogementRepository().listerParTenant(tenantId),
    );
  const logementId = event.url.searchParams.get("logement") ?? logements[0]?.id ?? "";
  const logement = logements.find((l) => l.id === logementId) ?? null;

  const maintenant = new Date().toISOString();
  const profil = profilHaDepuisRole(session.user.role) ?? "gestionnaire";

  if (!logement) {
    return { d, langue, logements: [], logement: null, etats: [], droits: [], box: null, maintenant };
  }

  const [etatsBruts, droits, box] = await Promise.all([
    new DrizzleEtatsHaRepository().listerPourLogement(tenantId, logement.id),
    new DrizzleDroitsHaRepository().listerParLogement(tenantId, logement.id),
    resoudreBoxDuLogement(tenantId, logement.id).catch(() => null),
  ]);

  const capacitesDuProfil = new Set(
    droits
      .filter((droit) => droit.profil === profil)
      .map((droit) => `${droit.capacite}:${droit.cible}`),
  );

  // Cache 30 s (T027) : les états déjà lus sont affichés tout de suite ; sinon
  // un rafraîchissement est lancé sans bloquer la page. La fenêtre du séjour
  // n'entre jamais dans ce cache — elle reste calculée à chaque requête.
  const cibles = etatsBruts.map((etat) => etat.cible);
  const etatsFrais = cacheEtatsHa.lire(tenantId, logement.id);
  if (!etatsFrais && box && cibles.length > 0) {
    void etatsFraisPourLogement({
      tenantId,
      logementId: logement.id,
      boxId: box.boxId,
      cibles,
    }).catch(() => {});
  }
  const etatsAffiches = fusionnerEtatsFrais(etatsBruts, etatsFrais, maintenant);

  const etats = etatsAffiches.map((etat) => {
    const affichable = etatAffichable({
      valeur: etat.valeur,
      constateLe: etat.constateLe,
      maintenant,
    });
    return {
      cible: etat.cible,
      capacite: etat.capacite,
      // La valeur reste lisible même périmée : c'est l'ÂGE qui prévient.
      valeur: affichable?.valeur ?? null,
      age: affichable ? formaterAge(d, affichable.ageS) : d.jamaisRecu,
      periem: affichable?.periem ?? true,
      pilotable: capacitesDuProfil.has(`${etat.capacite}:${etat.cible}`),
      ref: crypto.randomUUID(),
    };
  });

  return {
    d,
    langue,
    logements: logements.map((l) => ({ id: l.id, nom: l.nom, code: l.code })),
    logement: { id: logement.id, nom: logement.nom, code: logement.code },
    etats,
    droits: droits.map((droit) => ({
      profil: droit.profil,
      niveau: droit.niveau,
      capacite: droit.capacite,
      cible: droit.cible,
    })),
    capacites: Object.keys(CAPACITES_PAR_DEFAUT),
    box: box ? { boxId: box.boxId, source: box.source } : null,
    profil,
    maintenant,
  };
};

export const actions = {
  commander: async (event) => {
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const logementId = texte(donnees, "logementId");
    const capacite = texte(donnees, "capacite");
    const cible = texte(donnees, "cible");
    const ref = texte(donnees, "ref") || crypto.randomUUID();

    const valeurBrute = texte(donnees, "valeur");
    const valeur =
      valeurBrute === "true" ? true : valeurBrute === "false" ? false : Number(valeurBrute);

    const profil = profilHaDepuisRole(session.user.role);
    if (!profil || !logementId || !capacite || !cible) {
      return { ok: false, erreur: "refuse" as const };
    }

    try {
      exigerGestionLogement(
        await perimetreDeSession(session, tenantId),
        logementId,
      );
      const resultat = await commanderDepuisLcd(
        {
          tenantId,
          logementId,
          capacite,
          cible,
          valeur,
          acteur: session.user.email ?? session.user.id,
          profil,
          confirme: donnees.get("confirme") === "on",
          sejour: null,
        },
        ref,
      );
      return { ok: resultat.outcome === "performed", resultat };
    } catch (erreur) {
      if (isRedirect(erreur)) throw erreur;
      logErreur("hote.ha.commander", erreur, { tenantId, logementId, capacite });
      return { ok: false, erreur: "echec" as const };
    }
  },
} satisfies Actions;
