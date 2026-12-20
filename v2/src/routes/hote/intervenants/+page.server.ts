import { isRedirect, redirect } from "@sveltejs/kit";
import {
  decalerMois,
  joursDuMois,
  moisCourant,
} from "@/domain/calendrier";
import {
  LIBELLES_SPECIALITE_PRESTATAIRE,
  profilCorrespondAuFiltre,
  SPECIALITES_PRESTATAIRE,
  trierPrestataires,
} from "@/domain/prestataire";
import { ErreurMetier } from "@/domain/erreurs";
import { EnregistrerProfilPrestataire } from "@/application/use-cases/enregistrer-profil-prestataire";
import { DrizzlePrestataireRepository } from "@/infrastructure/db/repositories/prestataire-repository";
import { DrizzleZoneRepository } from "@/infrastructure/db/repositories/zone-repository";
import { centimesDepuisSaisie, formaterEuros } from "@/lib/format";
import { logErreur } from "@/lib/logger";
import { logAudit } from "@/lib/server/audit";
import {
  analyserPlage,
  formaterEcartMoyen,
  libelleScore,
  TOLERANCE_ECART_DUREE_MINUTES,
  TOLERANCE_PONCTUALITE_MINUTES,
  type ScoreIntervenant,
} from "@/domain/score-intervenant";
import { CalculerScoresIntervenants } from "@/application/use-cases/score-intervenant";
import { DrizzleScoreIntervenantRepository } from "@/infrastructure/db/repositories/score-intervenant-repository";
import { DrizzleUserRepository } from "@/infrastructure/db/repositories/user-repository";
import { traductionsIntervenants } from "@/lib/i18n-intervenants";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import type { Actions, PageServerLoad } from "./$types";
import { langueRequete } from "@/lib/server/langue";
import { formaterMessage as tf } from "@/lib/i18n/message";

const SANS_MESURE = "—";

/** Période par défaut : le mois courant, borné aux jours du mois. */
function periodeDefaut(): { du: string; au: string } {
  const mois = moisCourant();
  const jours = joursDuMois(mois);
  return { du: jours[0]!, au: jours[jours.length - 1]! };
}

function formaterJour(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export const load: PageServerLoad = async (event) => {
  const session = requireRole(event, ["admin", "hote"]);
  const tenantId = tenantIdDeSession(session);

  const defauts = periodeDefaut();
  const { plage, erreur } = analyserPlage(
    event.url.searchParams.get("du"),
    event.url.searchParams.get("au"),
    defauts,
  );

  const [scores, prestataires, annuaire, zones] = await Promise.all([
    new CalculerScoresIntervenants(
      new DrizzleScoreIntervenantRepository(),
    ).executer({ tenantId, du: plage.du, au: plage.au }),
    new DrizzleUserRepository().listerParRole(tenantId, "presta"),
    new DrizzlePrestataireRepository().lister(tenantId),
    new DrizzleZoneRepository().lister(tenantId),
  ]);

  const langue = langueRequete(event);
  const t = traductionsIntervenants(langue);
  const noms = new Map(prestataires.map((user) => [user.id, user]));

  const specialiteDemandee =
    event.url.searchParams.get("specialite")?.trim() ?? "";
  const specialite = (SPECIALITES_PRESTATAIRE as readonly string[]).includes(
    specialiteDemandee,
  )
    ? specialiteDemandee
    : "";
  const zoneDemandee = event.url.searchParams.get("zone")?.trim() ?? "";
  const zone = zones.some((entree) => entree.id === zoneDemandee)
    ? zoneDemandee
    : "";
  const annuaireFiltre = trierPrestataires(
    annuaire.filter((profil) =>
      profilCorrespondAuFiltre(profil, {
        specialite: specialite || undefined,
        zoneId: zone || undefined,
      }),
    ),
  );

  const formaterRetard = (minutes: number | null) =>
    formaterEcartMoyen(minutes) ?? SANS_MESURE;
  const ecartMoyen = (score: ScoreIntervenant) =>
    formaterRetard(score.ecartMoyenMinutes);
  const retardMoyen = (score: ScoreIntervenant) =>
    formaterRetard(score.retardMoyenMinutes);

  const lignes = scores.map((score) => ({
    id: score.userId,
    nom: noms.get(score.userId)?.name ?? score.userId,
    email: noms.get(score.userId)?.email ?? null,
    score: score.score,
    scoreLibelle: libelleScore(score.score),
    qualite: score.qualite,
    qualiteLibelle: libelleScore(score.qualite),
    qualiteDetail: tf(t.detailQualite, { sansRefus: score.preuvesValideesSansRefus, refusees: score.preuvesRefuseesAuMoinsUneFois }, langueRequete(event)),
    ponctualite: score.ponctualite,
    ponctualiteLibelle: libelleScore(score.ponctualite),
    ponctualiteDetail: tf(t.detailPonctualite, { aLHeure: score.pointagesALHeure, mesurables: score.pointagesMesurables, retardMoyen: retardMoyen(score) }, langueRequete(event)),
    regularite: score.regularite,
    regulariteLibelle: libelleScore(score.regularite),
    regulariteDetail: tf(t.detailRegularite, { conformes: score.dureesConformes, mesurables: score.dureesMesurables, ecartMoyen: ecartMoyen(score) }, langueRequete(event)),
    interventions: score.interventions,
    interventionsDetail: tf(t.detailInterventions, { total: score.interventions, annulees: score.annulees }, langueRequete(event)),
    preuvesDetail: tf(t.detailPreuves, { validees: score.preuvesValideesSansRefus, refusees: score.preuvesRefuseesAuMoinsUneFois, enAttente: score.preuvesEnAttente }, langueRequete(event)),
  }));

  const scoresMesurables = scores
    .map((score) => score.score)
    .filter((valeur): valeur is number => valeur !== null);
  const scoreMoyen =
    scoresMesurables.length === 0
      ? null
      : Math.round(
          scoresMesurables.reduce((total, valeur) => total + valeur, 0) /
            scoresMesurables.length,
        );

  const aujourdHui = new Date();
  const mois = moisCourant(aujourdHui);
  const joursMois = joursDuMois(mois);
  const moisPrecedent = decalerMois(mois, -1);
  const joursMoisPrecedent = joursDuMois(moisPrecedent);

  return { t,
    langue,
    du: plage.du,
    au: plage.au,
    aujourdHui: new Date().toISOString().slice(0, 10),
    periodeInvalide: erreur,
    periodeAffichee: tf(t.periodeAffichee, { du: plage.du, au: plage.au }, langueRequete(event)),
    raccourcis: {
      moisCourant: `/hote/intervenants?du=${joursMois[0]}&au=${joursMois[joursMois.length - 1]}`,
      moisPrecedent: `/hote/intervenants?du=${joursMoisPrecedent[0]}&au=${joursMoisPrecedent[joursMoisPrecedent.length - 1]}`,
      douzeMois: `/hote/intervenants?du=${formaterJour(
        new Date(aujourdHui.getTime() - 364 * 86_400_000),
      )}&au=${formaterJour(aujourdHui)}`,
    },
    lignes,
    scoreMoyen,
    scoreMoyenLibelle: libelleScore(scoreMoyen),
    tolerances: {
      ponctualite: TOLERANCE_PONCTUALITE_MINUTES,
      ecart: TOLERANCE_ECART_DUREE_MINUTES,
    },
    annuaire: annuaireFiltre.map((profil) => ({
      id: profil.userId,
      nom: profil.nom,
      email: profil.email,
      telephone: profil.telephone,
      specialites: profil.specialites.map(
        (valeur) => LIBELLES_SPECIALITE_PRESTATAIRE[valeur],
      ),
      specialitesValeurs: profil.specialites,
      zones: profil.zones,
      zoneIds: profil.zones.map((entree) => entree.id),
      tarifCentimes: profil.tarifHoraireCentimes,
      tarif: profil.tarifHoraireCentimes === null
        ? null
        : formaterEuros(profil.tarifHoraireCentimes),
      rcExpireLe: profil.rcExpireLe,
    })),
    annuaireTotal: annuaire.length,
    specialites: SPECIALITES_PRESTATAIRE.map((valeur) => ({
      valeur,
      libelle: LIBELLES_SPECIALITE_PRESTATAIRE[valeur],
    })),
    zones: zones.map((entree) => ({ id: entree.id, nom: entree.nom })),
    specialite,
    zone,
    ok: event.url.searchParams.get("ok"),
    erreur: event.url.searchParams.get("erreur"),
  };
};

function texte(donnees: FormData, nom: string): string {
  return String(donnees.get(nom) ?? "").trim();
}

export const actions = {
  profil: async (event) => {
    const langue = langueRequete(event);
    const t = traductionsIntervenants(langue);
    const session = requireRole(event, ["admin", "hote"]);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const userId = texte(donnees, "userId");

    const tarifBrut = texte(donnees, "tarif");
    const tarifCentimes =
      tarifBrut === "" ? null : centimesDepuisSaisie(tarifBrut);

    try {
      if (tarifBrut !== "" && tarifCentimes === null) {
        throw new ErreurMetier(
          "PRESTATAIRE_INVALIDE",
          t.errTarifHoraire,
        );
      }
      const profil = await new EnregistrerProfilPrestataire(
        new DrizzlePrestataireRepository(),
      ).executer({
        tenantId,
        userId,
        telephone: texte(donnees, "telephone") || null,
        specialites: donnees.getAll("specialites").map(String),
        tarifHoraireCentimes: tarifCentimes,
        zoneIds: donnees.getAll("zones").map(String),
      });
      await logAudit(event, {
        action: "prestataire.profil",
        cible: profil.userId,
        payload: {
          specialites: profil.specialites,
          zones: profil.zones.map((zone) => zone.id),
          tarifHoraireCentimes: profil.tarifHoraireCentimes,
        },
      });
    } catch (erreur) {
      if (isRedirect(erreur)) throw erreur;
      if (erreur instanceof ErreurMetier) {
        redirect(
          303,
          `/hote/intervenants?erreur=${encodeURIComponent(erreur.message)}`,
        );
      }
      logErreur("intervenants.profil", erreur, { tenantId, userId });
      redirect(303, "/hote/intervenants?erreur=inattendu");
    }

    redirect(303, "/hote/intervenants?ok=profil");
  },
} satisfies Actions;
