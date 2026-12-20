/**
 * /proprio/ha — le propriétaire consulte et borne (spec 008, T032 / US4).
 *
 * Deux règles, et elles ne se discutent pas :
 *
 *   1. **Jamais la porte.** Le propriétaire n'ouvre pas : il n'est pas sur
 *      place, et une ouverture à distance depuis un compte propriétaire est
 *      exactement ce qu'on ne veut pas pouvoir nier. La capacité n'est même
 *      pas affichée.
 *   2. **Lecture toujours, consignes bornées.** Il voit les états et peut
 *      ajuster une consigne de clim ou de chauffage. Les bornes restent celles
 *      du domaine (`capacites.ts`) : l'écran ne les élargit pas.
 *
 * Le périmètre vient de `logement_proprietaires`, pas d'un paramètre : un
 * propriétaire ne peut pas changer de logement en changeant l'URL.
 */

import { isRedirect } from "@sveltejs/kit";
import { cacheEtatsHa } from "@/domain/ha/cache-etats";
import { etatAffichable } from "@/domain/ha/fraicheur";
import {
  etatsFraisPourLogement,
  fusionnerEtatsFrais,
} from "@/lib/server/etats-ha-affichage";
import { DrizzleDroitsHaRepository } from "@/infrastructure/db/repositories/droits-ha-repository";
import { DrizzleEtatsHaRepository } from "@/infrastructure/db/repositories/etats-ha-repository";
import { DrizzleLogementProprietaireRepository } from "@/infrastructure/db/repositories/logement-proprietaire-repository";
import { logErreur } from "@/lib/logger";
import { formaterAge, traductionsHa } from "@/lib/i18n-ha";
import { langueRequete } from "@/lib/server/langue";
import { commanderDepuisLcd } from "@/lib/server/service-commande-ha";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import { resoudreBoxDuLogement } from "@/lib/server/sites-config";
import type { Actions, PageServerLoad } from "./$types";

/** Capacités qu'un propriétaire ne peut PAS déclencher, quoi qu'il arrive. */
const INTERDITES_PROPRIETAIRE = new Set(["ouvrir_porte"]);

function texte(donnees: FormData, nom: string): string {
  return String(donnees.get(nom) ?? "").trim();
}

export const load: PageServerLoad = async (event) => {
  const session = requireRole(event, ["proprietaire", "admin"]);
  const tenantId = tenantIdDeSession(session);
  const langue = langueRequete(event);
  const d = traductionsHa(langue);

  // Le périmètre est résolu depuis le mandat, jamais depuis l'URL.
  const logements =
    session.user.role === "proprietaire"
      ? await new DrizzleLogementProprietaireRepository().listerLogements(
          tenantId,
          session.user.id,
        )
      : [];
  const demande = event.url.searchParams.get("logement") ?? "";
  // Un identifiant hors périmètre retombe sur le premier logement possédé —
  // jamais sur une erreur qui révélerait l'existence d'un autre logement.
  const logement =
    logements.find((l) => l.id === demande) ?? logements[0] ?? null;

  if (!logement) {
    return { d, langue, logements: [], logement: null, etats: [], box: null };
  }

  const maintenant = new Date().toISOString();
  const [etatsBruts, droits, box] = await Promise.all([
    new DrizzleEtatsHaRepository().listerPourLogement(tenantId, logement.id),
    new DrizzleDroitsHaRepository().lister(tenantId, logement.id, "proprietaire"),
    resoudreBoxDuLogement(tenantId, logement.id).catch(() => null),
  ]);

  const capacitesAutorisees = new Set(
    droits
      .filter((droit) => droit.niveau === "action")
      .filter((droit) => !INTERDITES_PROPRIETAIRE.has(droit.capacite))
      .map((droit) => `${droit.capacite}:${droit.cible}`),
  );

  // Cache 30 s (T027) : valeur déjà lue affichée tout de suite, rafraîchissement
  // lancé en arrière-plan sinon. Jamais la fenêtre du séjour dans ce cache.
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

  const etats = etatsAffiches
    // La porte n'est pas montrée du tout : pas de bouton grisé, pas de ligne.
    .filter((etat) => !INTERDITES_PROPRIETAIRE.has(etat.capacite))
    .map((etat) => {
      const affichable = etatAffichable({
        valeur: etat.valeur,
        constateLe: etat.constateLe,
        maintenant,
      });
      return {
        cible: etat.cible,
        capacite: etat.capacite,
        valeur: affichable?.valeur ?? null,
        age: affichable ? formaterAge(d, affichable.ageS) : d.jamaisRecu,
        periem: affichable?.periem ?? true,
        pilotable: capacitesAutorisees.has(`${etat.capacite}:${etat.cible}`),
        ref: crypto.randomUUID(),
      };
    });

  return {
    d,
    langue,
    logements: logements.map((l) => ({ id: l.id, nom: l.nom })),
    logement: { id: logement.id, nom: logement.nom },
    etats,
    box: box ? { boxId: box.boxId } : null,
  };
};

export const actions = {
  commander: async (event) => {
    const session = requireRole(event, ["proprietaire", "admin"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const logementId = texte(donnees, "logementId");
    const capacite = texte(donnees, "capacite");
    const cible = texte(donnees, "cible");
    const ref = texte(donnees, "ref") || crypto.randomUUID();
    const valeurBrute = texte(donnees, "valeur");
    const valeur =
      valeurBrute === "true"
        ? true
        : valeurBrute === "false"
          ? false
          : Number(valeurBrute);

    if (INTERDITES_PROPRIETAIRE.has(capacite)) {
      return { ok: false, erreur: "refuse" as const };
    }

    // Le logement doit être dans le périmètre : sans ce contrôle, l'action
    // contournerait la RLS de lecture et servirait de sonde.
    if (session.user.role === "proprietaire") {
      const possedes =
        await new DrizzleLogementProprietaireRepository().listerLogements(
          tenantId,
          session.user.id,
        );
      if (!possedes.some((l) => l.id === logementId)) {
        return { ok: false, erreur: "refuse" as const };
      }
    }

    if (!logementId || !capacite || !cible) {
      return { ok: false, erreur: "refuse" as const };
    }

    try {
      const resultat = await commanderDepuisLcd(
        {
          tenantId,
          logementId,
          capacite,
          cible,
          valeur,
          acteur: session.user.email ?? session.user.id,
          profil: "proprietaire",
          confirme: donnees.get("confirme") === "on",
          sejour: null,
        },
        ref,
      );
      return { ok: resultat.outcome === "performed", resultat };
    } catch (erreur) {
      if (isRedirect(erreur)) throw erreur;
      logErreur("proprio.ha.commander", erreur, {
        tenantId,
        logementId,
        capacite,
      });
      return { ok: false, erreur: "echec" as const };
    }
  },
} satisfies Actions;
