import { ObtenirParametresFiscaux } from "@/application/use-cases/parametres-fiscaux";
import {
  OBLIGATIONS_CONFORMITE,
  obligationsAffichables,
} from "@/domain/conformite-publique";
import { filtrerParPerimetre } from "@/domain/perimetre";
import { DrizzleAnnoncesConformiteRepository } from "@/infrastructure/db/repositories/annonces-conformite-repository";
import { DrizzleFichesPoliceRepository } from "@/infrastructure/db/repositories/fiches-police-repository";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { DrizzleParametresFiscauxRepository } from "@/infrastructure/db/repositories/parametres-fiscaux-repository";
import { jourParis } from "@/lib/date-paris";
import { perimetreDeSession } from "@/lib/server/perimetre";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import type { PageServerLoad } from "./$types";
import { langueRequete } from "@/lib/server/langue";
import { traductionsConformiteLogements } from "@/lib/i18n-conformite-logements";
import { traductionsConformitePublique } from "@/lib/i18n/public/conformite-publique";

/**
 * Tableau de conformité par logement (spec 009, US11 / T204).
 *
 * Aucune table dédiée : chaque obligation est lue à sa source de vérité
 * existante (annonce, copropriété, paramètres fiscaux, fiches police). Le
 * tableau dit ce qui est rempli ou manquant, il ne certifie rien à la place
 * de l'hôte.
 */
export const load: PageServerLoad = async (event) => {
  const langue = langueRequete(event);
  const t = traductionsConformiteLogements(langue);
  const session = requireRole(event, ["admin", "hote"]);
  const tenantId = tenantIdDeSession(session);
  const perimetre = await perimetreDeSession(session, tenantId);
  const logements = filtrerParPerimetre(
    perimetre,
    await new DrizzleLogementRepository().listerParTenant(tenantId),
  ).filter((logement) => logement.statut !== "archive");

  const [fiscal, fiches] = await Promise.all([
    new ObtenirParametresFiscaux(
      new DrizzleParametresFiscauxRepository(),
    ).executer(tenantId),
    new DrizzleFichesPoliceRepository().lister(tenantId, 1_000),
  ]);
  const fichesParLogement = new Map<string, number>();
  for (const fiche of fiches) {
    fichesParLogement.set(
      fiche.logementId,
      (fichesParLogement.get(fiche.logementId) ?? 0) + 1,
    );
  }

  const depotAnnonce = new DrizzleAnnoncesConformiteRepository();
  const lignes = await Promise.all(
    logements.map(async (logement) => {
      const conformite = await depotAnnonce.trouverParLogement(
        tenantId,
        logement.id,
      );
      const obligations = [
        {
          code: "enregistrement",
          libelle: t.obligations.enregistrement,
          fait: Boolean(conformite?.numeroEnregistrement),
          lien: `/hote/annonce?logement=${logement.id}`,
        },
        {
          code: "dpe-ges",
          libelle: t.obligations["dpe-ges"],
          fait: Boolean(conformite?.dpeClasse && conformite?.gesClasse),
          lien: `/hote/annonce?logement=${logement.id}`,
        },
        {
          code: "copro",
          libelle: t.obligations.copro,
          fait: logement.coproVerifiee,
          lien: `/hote/onboarding?logement=${logement.id}`,
        },
        {
          code: "taxe",
          libelle: t.obligations.taxe,
          fait: fiscal.taxeSejourNuitPersonneCentimes > 0,
          lien: "/hote/entite",
        },
        {
          code: "police",
          libelle: t.obligations.police,
          fait: (fichesParLogement.get(logement.id) ?? 0) > 0,
          lien: "/hote/police",
        },
      ];
      return {
        id: logement.id,
        nom: logement.nom,
        code: logement.code,
        publication: logement.publication,
        obligations,
        faites: obligations.filter((obligation) => obligation.fait).length,
        total: obligations.length,
      };
    }),
  );

  // FR-085/T205 : la même source datée que la page publique, jamais une
  // affirmation sans preuve encore valide.
  const sources = obligationsAffichables(
    OBLIGATIONS_CONFORMITE,
    jourParis(),
  ).map((obligation) => ({
    ...obligation,
    titre:
      traductionsConformitePublique(langue).obligations[obligation.code]
        ?.titre ?? obligation.titre,
  }));

  return {
    langue,
    t,
    lignes,
    totalLogements: lignes.length,
    complets: lignes.filter((ligne) => ligne.faites === ligne.total).length,
    manquants: lignes.reduce(
      (total, ligne) => total + (ligne.total - ligne.faites),
      0,
    ),
    sources,
  };
};
