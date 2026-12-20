/**
 * Présentation des rapports (spec 011, T030).
 *
 * Liens d'écran (période, comparaison, onglets), libellé de période et
 * compteurs formatés, extraits du `load` historique de
 * `routes/hote/rapports/+page.server.ts` (complexité 288). Module pur :
 * aucune dépendance DB/SvelteKit ; les fonctions de formatage i18n sont
 * injectées par la route pour rester testables sans serveur.
 */

import {
  ajouterJours,
  dateIsoValide,
  decalerMois,
  joursDuMois,
  moisCourant,
  moisValide,
  nuitsEntre,
} from "./calendrier";
import { decalerPeriode, typePeriodeValide } from "./statistiques";
import type {
  DemandePeriode,
  ModeComparaison,
  PointSerie,
  TypePeriode,
} from "./statistiques";
import {
  moyenne,
  calculerBlocDemande,
  calculerBlocExploitation,
  calculerBlocQualite,
} from "./rapports-calculs";

/** Fenêtre de la série affichée : 12 mois jusqu'à la fin de la période. */
export const MOIS_SERIE = 12;

export const ONGLETS_RAPPORTS = [
  "performance",
  "revenus",
  "demande",
  "exploitation",
] as const;
export type OngletRapports = (typeof ONGLETS_RAPPORTS)[number];

export function ongletValide(valeur: string): valeur is OngletRapports {
  return (ONGLETS_RAPPORTS as readonly string[]).includes(valeur);
}

export function debutSeriePour(dernierMois: string): string {
  return `${decalerMois(dernierMois, 1 - MOIS_SERIE)}-01`;
}

export interface ContexteLiens {
  demande: DemandePeriode;
  type: TypePeriode;
  modeComparaison: ModeComparaison;
  onglet: OngletRapports;
  suffixeZone: string;
  premierCourant: string;
  dernierCourant: string;
  urlActuelle: URL;
}

/** Lien vers une période demandée, avec la zone active conservée. */
export function lienPeriode(cible: DemandePeriode, contexte: ContexteLiens): string {
  const params = new URLSearchParams();
  if (cible.type === "mois") {
    params.set("mois", cible.ancre ?? moisCourant());
  } else if (cible.type === "personnalisee") {
    params.set("periode", "personnalisee");
    params.set("debut", cible.debut ?? contexte.premierCourant);
    params.set("fin", cible.fin ?? contexte.dernierCourant);
  } else {
    params.set("periode", cible.type);
    if (cible.ancre) params.set("ancre", cible.ancre);
  }
  if (contexte.modeComparaison === "n-1") params.set("comparer", "n-1");
  if (contexte.onglet !== "performance") params.set("onglet", contexte.onglet);
  return `/hote/rapports?${params.toString()}${contexte.suffixeZone}`;
}

export interface FamillesLiens {
  liensPeriode: {
    mois: string;
    trimestre: string;
    annee: string;
    personnalisee: string;
  };
  precedent: string;
  suivant: string;
  courant: string;
  suffixeExport: string;
}

export function construireLiensPeriode(
  contexte: ContexteLiens,
  periode: { debut: string; fin: string },
  dernierInclus: string,
): FamillesLiens {
  const moisDuDebut = periode.debut.slice(0, 7);
  const liensPeriode = {
    mois: lienPeriode({ type: "mois", ancre: moisDuDebut }, contexte),
    trimestre: lienPeriode({ type: "trimestre", ancre: moisDuDebut }, contexte),
    annee: lienPeriode({ type: "annee", ancre: periode.debut.slice(0, 4) }, contexte),
    personnalisee: lienPeriode(
      {
        type: "personnalisee",
        debut:
          contexte.type === "personnalisee"
            ? periode.debut
            : contexte.premierCourant,
        fin:
          contexte.type === "personnalisee"
            ? dernierInclus
            : contexte.dernierCourant,
      },
      contexte,
    ),
  };

  const precedent =
    contexte.type === "personnalisee"
      ? ""
      : lienPeriode(decalerPeriode(contexte.demande, -1), contexte);
  const suivant =
    contexte.type === "personnalisee"
      ? ""
      : lienPeriode(decalerPeriode(contexte.demande, 1), contexte);
  const courantDemande: DemandePeriode =
    contexte.type === "annee"
      ? { type: "annee", ancre: moisCourant().slice(0, 4) }
      : contexte.type === "trimestre"
        ? { type: "trimestre", ancre: moisCourant() }
        : { type: "mois", ancre: moisCourant() };
  const courant =
    contexte.type === "personnalisee" ? "" : lienPeriode(courantDemande, contexte);

  const exportParams = new URLSearchParams({
    debut: periode.debut,
    fin: dernierInclus,
  });
  const suffixeExport = `${exportParams.toString()}${contexte.suffixeZone}`;

  return { liensPeriode, precedent, suivant, courant, suffixeExport };
}

/** Lien de comparaison : recopie l'URL courante et change `comparer`. */
export function lienComparaison(mode: ModeComparaison, urlActuelle: URL): string {
  const params = new URLSearchParams(urlActuelle.searchParams);
  params.set("comparer", mode);
  return `/hote/rapports?${params.toString()}`;
}

/** Lien d'onglet : recopie l'URL courante et change `onglet`. */
export function lienOnglet(ongletCible: OngletRapports, urlActuelle: URL): string {
  const params = new URLSearchParams(urlActuelle.searchParams);
  params.set("onglet", ongletCible);
  return `/hote/rapports?${params.toString()}`;
}

export type FormaterDate = (date: string) => string;
export type FormaterMois = (anneeMois: string) => string;

export function libellePeriode(
  type: TypePeriode,
  ancre: string,
  periode: { debut: string; fin: string },
  dernierInclus: string,
  formatDate: FormaterDate,
  formaterMoisLong: (date: Date) => string,
  libelles: { trimestre: string; du: string; au: string },
): string {
  if (type === "mois") {
    return formaterMoisLong(new Date(`${ancre}-01T12:00:00Z`));
  }
  if (type === "trimestre") {
    const numero = Math.floor((Number(ancre.slice(5, 7)) - 1) / 3) + 1;
    return `${libelles.trimestre} ${numero} ${ancre.slice(0, 4)}`;
  }
  if (type === "annee") return ancre;
  return `${libelles.du} ${formatDate(periode.debut)} ${libelles.au} ${formatDate(dernierInclus)}`;
}

export interface FormateursRapports {
  pourcent: (valeur: number | null) => string;
  pourcentPrecis: (valeur: number | null) => string;
  euros: (centimes: number | null) => string;
  nombre: (valeur: number) => string;
}

export function construireFormateurs(
  langue: string,
  formaterEuros: (centimes: number, langue?: string) => string,
  formaterNombre: (
    valeur: number,
    langue: string,
    options: Intl.NumberFormatOptions,
  ) => string,
): FormateursRapports {
  const pourcent = (valeur: number | null) =>
    valeur === null ? "—" : `${Math.round(valeur * 100)} %`;
  const pourcentPrecis = (valeur: number | null) =>
    valeur === null
      ? "—"
      : formaterNombre(valeur, langue, {
          style: "percent",
          maximumFractionDigits: 1,
        });
  const euros = (centimes: number | null) =>
    centimes === null ? "—" : formaterEuros(centimes, langue);
  const nombre = (valeur: number) =>
    formaterNombre(valeur, langue, { maximumFractionDigits: 1 });
  return { pourcent, pourcentPrecis, euros, nombre };
}

export function texteVariation(
  valeur: number | null,
  precedent: number | null,
  libelleComparaison: string,
  ecartPourcent: (valeur: number | null, precedent: number | null) => number | null,
  formaterNombre: (
    valeur: number,
    langue: string,
    options: Intl.NumberFormatOptions,
  ) => string,
  langue: string,
): string {
  const ecart = ecartPourcent(valeur, precedent);
  if (ecart === null) return "—";
  const signe = formaterNombre(ecart, langue, {
    style: "percent",
    maximumFractionDigits: 1,
    signDisplay: "always",
  });
  return `${signe} ${libelleComparaison}`;
}

/** Demande de période depuis les paramètres URL (logique historique inchangée). */
export function demandeDepuisParametres(url: URL, aujourdHuiMois: string) {
  const typeParam = url.searchParams.get("periode") ?? "mois";
  const type: TypePeriode = typePeriodeValide(typeParam) ? typeParam : "mois";
  const moisParam = url.searchParams.get("mois");
  const ancreMois =
    moisParam && moisValide(moisParam) ? moisParam : aujourdHuiMois;
  const ancreParam = url.searchParams.get("ancre") ?? "";
  const ancre =
    type === "annee"
      ? /^\d{4}$/.test(ancreParam)
        ? ancreParam
        : ancreMois.slice(0, 4)
      : moisValide(ancreParam)
        ? ancreParam
        : ancreMois;
  const joursCourants = joursDuMois(aujourdHuiMois);
  const premierCourant = joursCourants[0]!;
  const dernierCourant = joursCourants[joursCourants.length - 1]!;
  const debutParam = url.searchParams.get("debut") ?? "";
  const finParam = url.searchParams.get("fin") ?? "";
  const debutCustom = dateIsoValide(debutParam) ? debutParam : premierCourant;
  const finCustom = dateIsoValide(finParam) ? finParam : dernierCourant;
  // Une période personnalisée reste bornée : au-delà d'un an, la lecture de
  // comparaison doublerait l'historique chargé pour un écran de pilotage.
  const longueurCustom = nuitsEntre(debutCustom, ajouterJours(finCustom, 1));
  const customValide = debutCustom <= finCustom && longueurCustom <= 366;
  const demande: DemandePeriode =
    type === "personnalisee"
      ? {
          type,
          debut: customValide ? debutCustom : premierCourant,
          fin: customValide ? finCustom : dernierCourant,
        }
      : { type, ancre };
  return { type, ancre, demande, premierCourant, dernierCourant };
}

export function joursSemaineLibelles(
  formater: (date: Date, options: Intl.DateTimeFormatOptions) => string,
): string[] {
  return Array.from({ length: 7 }, (_, index) =>
    formater(new Date(Date.UTC(2026, 0, 5 + index, 12)), {
      weekday: "short",
      timeZone: "UTC",
    }),
  );
}

// --- Sections du rendu (spec 011, T030) ---
// Les trois builders ci-dessous portent le formatage du `return` historique :
// `buildSectionPerformance` (KPIs, série, mix, extras, alertes, par logement/zone,
// recouvrement, trésorerie, relances, payouts, relevés, calendrier, recos, gap),
// `buildSectionDemande` et `buildSectionExploitation`. La route les assemble :
// son `load` reste sous le seuil de complexité 25 (Archify).

export interface ContextePerformance {
  // Champs typés pour les tableaux consommés par l'écran (les callbacks de la
  // page doivent être inférés, pas implicitement `any`) ; le reste des entrées
  // passe par l'index signature.
  serie: readonly PointSerie[];
  tranchesTresorerie: readonly {
    libelle: string;
    montantCentimes: number;
    nombre: number;
  }[];
  format: FormateursRapports & {
    texteVariation: (valeur: number | null, precedent: number | null) => string;
    traduireMois: (cle: string) => string;
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [cle: string]: any;
}

export function buildSectionPerformance(c: ContextePerformance) {
  const { t, indicateurs, indicateursPrecedents, indicateursADate, trevparCentimes, serie, mixCanal, extrasTotalCentimes, tauxAttacheExtras, panierExtrasCentimes, blocageResume, alertes, classement, parZone, nomZone, factureTotalCentimes, encaisseCentimes, tauxRecouvrement, dsoJours, balanceAgee, tranchesTresorerie, tresorerieTotale, facturesRelanceesSize, facturesPayeesApresRelance, tauxRecuperationRelances, payoutsPayesCount, delaiMoyenPaiementProprietaire, payoutsEnAttenteCount, envoisReussis, envoisConsultes, tauxConsultationReleves, dernierImport, lignesRapprochees, lignesOrphelines, tauxRapprochement, moisCalendrier, semainesCalendrier, joursSemaine, occupationSemaine, recosPeriodeCount, recosAppliquees, tauxAcceptationRecos, gapNuitsTotal, gapPotentielTotal, relancesBrutesCount, envoisBrutsCount } = c;
  const { pourcent, pourcentPrecis, euros, nombre, texteVariation, traduireMois } = c.format;
  const { formaterEuros, tf, langue } = c;
  return {
    kpis: [
          {
            libelle: t.kpiCa,
            valeur: formaterEuros(indicateurs.caCentimes),
            note: texteVariation(
              indicateurs.caCentimes,
              indicateursPrecedents.caCentimes,
            ),
          },
          {
            libelle: t.kpiOccupation,
            valeur: pourcentPrecis(indicateurs.tauxOccupation),
            note: `${tf(t.nuits, { n: indicateurs.nuitsVendues }, langue)} / ${tf(t.nuits, { n: indicateurs.nuitsDisponibles }, langue)} · ${texteVariation(
              indicateurs.tauxOccupation,
              indicateursPrecedents.tauxOccupation,
            )}`,
          },
          ...(indicateursADate
            ? [
                {
                  libelle: t.kpiOccupationADate,
                  valeur: pourcentPrecis(indicateursADate.tauxOccupation),
                  note: `${tf(t.nuits, { n: indicateursADate.nuitsVendues }, langue)} / ${tf(t.nuits, { n: indicateursADate.nuitsDisponibles }, langue)}`,
                },
              ]
            : []),
          {
            libelle: t.kpiAdr,
            valeur: euros(indicateurs.adrCentimes),
            note: texteVariation(
              indicateurs.adrCentimes,
              indicateursPrecedents.adrCentimes,
            ),
          },
          {
            libelle: t.kpiRevpar,
            valeur: euros(indicateurs.revparCentimes),
            note: texteVariation(
              indicateurs.revparCentimes,
              indicateursPrecedents.revparCentimes,
            ),
          },
          {
            libelle: t.kpiTrevpar,
            valeur: euros(trevparCentimes),
            note: "",
          },
          {
            libelle: t.kpiSejours,
            valeur: String(indicateurs.sejours),
            note: tf(t.annulations, { n: indicateurs.annulations }, langue),
          },
          {
            libelle: t.kpiDuree,
            valeur:
              indicateurs.dureeMoyenneNuits === null
                ? "—"
                : `${nombre(indicateurs.dureeMoyenneNuits)} ${t.uniteNuits}`,
            note: "",
          },
          {
            libelle: t.kpiLeadTime,
            valeur:
              indicateurs.leadTimeMoyenJours === null
                ? "—"
                : `${nombre(indicateurs.leadTimeMoyenJours)} ${t.uniteJours}`,
            note: "",
          },
        ],
    serie: serie.map((point) => ({
          cle: point.cle,
          libelle: traduireMois(point.cle),
          caCentimes: point.indicateurs.caCentimes,
          occupation: point.indicateurs.tauxOccupation,
          nuits: point.indicateurs.nuitsVendues,
        })),
    mixCanal: mixCanal.map((canal: any) => ({
          canal: canal.canal,
          reservations: canal.reservations,
          ca: formaterEuros(canal.caCentimes),
          commission: formaterEuros(canal.commissionCentimes),
          frais: formaterEuros(canal.fraisCentimes),
          net: formaterEuros(canal.netCentimes),
          part: pourcent(canal.partCa),
        })),
    extras: {
          total: formaterEuros(extrasTotalCentimes),
          tauxAttache: pourcentPrecis(tauxAttacheExtras),
          panier:
            panierExtrasCentimes === null
              ? "—"
              : formaterEuros(panierExtrasCentimes),
        },
    blocages: {
          nuits: blocageResume.nuitsBloquees,
          taux: pourcentPrecis(blocageResume.tauxBlocage),
          motifs: blocageResume.motifs.map((motif: any) => ({
            motif: motif.motif,
            nuits: motif.nuits,
            nombre: motif.nombre,
          })),
        },
    alertes: alertes.map((alerte: any) => ({
          id: alerte.id,
          severite: alerte.severite,
          message: alerte.message,
        })),
    parLogement: classement.map((ligne: any) => ({
          id: ligne.logementId,
          rang: ligne.rang,
          nom: ligne.logementNom,
          sejours: ligne.sejours,
          nuits: ligne.nuits,
          occupation: pourcent(ligne.occupation),
          adr: euros(ligne.adrCentimes),
          revpar: euros(ligne.revparCentimes),
          ca: formaterEuros(ligne.caCentimes),
          extras: formaterEuros(ligne.extrasCentimes),
          caTotal: formaterEuros(ligne.caTotalCentimes),
          part: pourcent(ligne.partCa),
          commission: formaterEuros(ligne.commissionCentimes),
          commissionCanal: formaterEuros(ligne.commissionCanalCentimes),
          fraisCanal: formaterEuros(ligne.fraisCanalCentimes),
          charges: formaterEuros(ligne.chargesCentimes),
          coutMenage: formaterEuros(ligne.coutMenageCentimes),
          depenses: formaterEuros(ligne.depensesCentimes),
          coutEntretien: formaterEuros(ligne.coutEntretienCentimes),
          coutSinistres: formaterEuros(ligne.coutSinistresCentimes),
          coutParNuit: euros(ligne.coutParNuitCentimes),
          net: formaterEuros(ligne.netCentimes),
          netNegatif: ligne.netCentimes < 0,
          seuil:
            ligne.seuilRentabilite === null
              ? "—"
              : pourcentPrecis(ligne.seuilRentabilite.tauxOccupation),
          seuilNuits:
            ligne.seuilRentabilite === null
              ? "—"
              : `${ligne.seuilRentabilite.nuitsNecessaires} ${t.uniteNuits}`,
        })),
    parZone: parZone.map((zone: any) => ({
          id: zone.zoneId || "sans-zone",
          nom: zone.zoneId
            ? nomZone.get(zone.zoneId) ?? zone.zoneId
            : t.sansZone,
          logements: zone.logements,
          sejours: zone.sejours,
          nuits: zone.nuits,
          occupation: pourcent(zone.occupation),
          ca: formaterEuros(zone.caCentimes),
          extras: formaterEuros(zone.extrasCentimes),
          caTotal: formaterEuros(zone.caTotalCentimes),
          coutMenage: formaterEuros(zone.coutMenageCentimes),
          depenses: formaterEuros(zone.depensesCentimes),
          part: pourcent(zone.partCa),
          net: formaterEuros(zone.netCentimes),
          netNegatif: zone.netCentimes < 0,
        })),
    recouvrement: {
          facture: formaterEuros(factureTotalCentimes),
          encaisse: formaterEuros(encaisseCentimes),
          taux: pourcentPrecis(tauxRecouvrement),
          dso:
            dsoJours === null
              ? "—"
              : `${nombre(dsoJours)} ${t.uniteJours}`,
          balanceAgee: balanceAgee.map((tranche: any) => ({
            libelle: tranche.libelle,
            nombre: tranche.nombre,
            montant: formaterEuros(tranche.montantCentimes),
          })),
          rapprochement: {
            taux: pourcentPrecis(tauxRapprochement),
            lignesRapprochees,
            lignesOrphelines,
            ecart:
              dernierImport === null
                ? "—"
                : `${(dernierImport.ecartBp / 100).toFixed(2)} %`,
          },
        },
    tresorerie: {
          total: formaterEuros(tresorerieTotale),
          tranches: tranchesTresorerie.map((tranche) => ({
            libelle: tranche.libelle,
            nombre: tranche.nombre,
            montant: formaterEuros(tranche.montantCentimes),
          })),
        },
    relances: {
          total: relancesBrutesCount,
          factures: facturesRelanceesSize,
          facturesPayees: facturesPayeesApresRelance,
          tauxRecuperation: pourcentPrecis(tauxRecuperationRelances),
        },
    payouts: {
          payes: payoutsPayesCount,
          enAttente: payoutsEnAttenteCount,
          delaiMoyen:
            delaiMoyenPaiementProprietaire === null
              ? "—"
              : `${nombre(delaiMoyenPaiementProprietaire)} ${t.uniteJours}`,
        },
    releves: {
          envoyes: envoisReussis,
          consultes: envoisConsultes,
          echecs: envoisBrutsCount - envoisReussis,
          tauxConsultation: pourcentPrecis(tauxConsultationReleves),
        },
    calendrier: {
          mois: moisCalendrier,
          semaines: semainesCalendrier,
        },
    joursSemaine,
    occupationSemaine: occupationSemaine.map((jour: any, index: any) => ({
          libelle: joursSemaine[index] ?? String(index + 1),
          valeur: Math.round((jour.tauxOccupation ?? 0) * 100),
        })),
    recos: {
          total: recosPeriodeCount,
          appliquees: recosAppliquees,
          tauxAcceptation: pourcentPrecis(tauxAcceptationRecos),
        },
    gap: {
          nuits: gapNuitsTotal,
          potentiel: formaterEuros(gapPotentielTotal),
        },
  };
}

export interface ContexteDemande {
  // `blocDemande` typé : la répartition (durée, lead time, groupe) est rendue
  // telle quelle dans la section, la page itère dessus avec des types inférés.
  blocDemande: ReturnType<typeof calculerBlocDemande>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [cle: string]: any;
}

export function buildSectionDemande(c: ContexteDemande) {
  const { t, blocDemande, indicateurs, panierVoyageurCentimes, suiviResume, entonnoirSuivi, pagesSuivi, campagnesSuivi, pickup7, pickup7Precedent, pickup7CaCentimes, formaterEuros } = c;
  const { pourcent, pourcentPrecis, euros, nombre } = c.format;
  const { repartitionDuree, repartitionLeadTime, parCanal, clientsTotal, clientsRecurrents, fidelisation, paniersOuverts, paniersPayesCount, tauxRecuperationPaniers, paniersOuvertsCentimes, paniersCreesCount, repartitionGroupe, recosPeriodeCount, recosAppliquees, tauxAcceptationRecos, visiteurs, sessions, conversions, tauxConversion, demandesPeriodeCount, demandesConverties, demandesRefusees, tauxConversionDemandes, motifsRefus, delaisSejours, promotions } = blocDemande;
  return {
    demande: {
          pickup: {
            nombre: pickup7.length,
            ca: formaterEuros(pickup7CaCentimes),
            variation: `${pickup7.length - pickup7Precedent.length >= 0 ? "+" : ""}${nombre(
              pickup7.length - pickup7Precedent.length,
            )} ${t.pickupVariation}`,
          },
          panierParVoyageur:
            panierVoyageurCentimes === null
              ? "—"
              : formaterEuros(panierVoyageurCentimes),
          visiteurs: String(visiteurs),
          sessions: String(sessions),
          conversions: String(conversions),
          tauxConversion: pourcentPrecis(tauxConversion),
          revenuAttribue: formaterEuros(suiviResume.revenuCentimes),
          pagesVues: String(entonnoirSuivi.parType.page_vue ?? 0),
          pages: pagesSuivi,
          campagnes: campagnesSuivi.map((campagne: any) => ({
            source: campagne.source ?? "—",
            campagne: campagne.campagne ?? "—",
            sessions: String(campagne.sessions),
            conversions: String(campagne.conversions),
            revenu: formaterEuros(campagne.revenuCentimes),
          })),
          soumissions: String(entonnoirSuivi.parType.soumission ?? 0),
          repartitionDuree,
          repartitionLeadTime,
          repartitionGroupe,
          parCanal: parCanal.map((canal: any) => ({
            canal: canal.canal,
            sejours: String(canal.sejours),
            annulations: String(canal.annulations),
            tauxAnnulation: pourcentPrecis(canal.tauxAnnulation),
            ca: formaterEuros(canal.caCentimes),
          })),
          clientsTotal: String(clientsTotal),
          clientsRecurrents: String(clientsRecurrents),
          tauxRecurrence: pourcentPrecis(
            clientsTotal > 0 ? clientsRecurrents / clientsTotal : null,
          ),
          ltv:
            fidelisation.ltvMoyenneCentimes === null
              ? "—"
              : formaterEuros(fidelisation.ltvMoyenneCentimes),
          ltvRecurrents:
            fidelisation.ltvRecurrentsCentimes === null
              ? "—"
              : formaterEuros(fidelisation.ltvRecurrentsCentimes),
          partCaRecurrents: pourcentPrecis(fidelisation.partCaRecurrents),
          paniersOuverts: String(paniersOuverts.length),
          paniersOuvertsValeur: formaterEuros(paniersOuvertsCentimes),
          paniersPayes: String(paniersPayesCount),
          tauxRecuperationPaniers: pourcentPrecis(tauxRecuperationPaniers),
          annulations: String(indicateurs.annulations),
          tauxAnnulation: pourcentPrecis(indicateurs.tauxAnnulation),
          panierMoyen: euros(indicateurs.panierMoyenCentimes),
          dureeMoyenne:
            indicateurs.dureeMoyenneNuits === null
              ? "—"
              : `${nombre(indicateurs.dureeMoyenneNuits)} ${t.uniteNuits}`,
          leadTime:
            indicateurs.leadTimeMoyenJours === null
              ? "—"
              : `${nombre(indicateurs.leadTimeMoyenJours)} ${t.uniteJours}`,
          demandesTotal: String(demandesPeriodeCount),
          demandesConverties: String(demandesConverties),
          demandesRefusees: String(demandesRefusees),
          tauxConversionDemandes: pourcentPrecis(tauxConversionDemandes),
          motifsRefus: motifsRefus.map((motif: any) => ({
            motif: motif.motif || t.motifSansRaison,
            nombre: String(motif.nombre),
          })),
          lastMinute: String(delaisSejours.lastMinute),
          partLastMinute: pourcentPrecis(delaisSejours.partLastMinute),
          sejoursCourts: String(delaisSejours.sejoursCourts),
          partSejoursCourts: pourcentPrecis(delaisSejours.partSejoursCourts),
          promotions: promotions.map((promotion: any) => ({
            code: promotion.code,
            reservations: String(promotion.reservations),
            ca: formaterEuros(promotion.caCentimes),
            part: pourcent(promotion.partCa),
          })),
        },
  };
}

type PointAvisTendance = { libelle: string; note: number | null };

export interface ContexteExploitation {
  // `bloc` et les champs de qualité consommés par la page sont typés pour que
  // ses graphiques (distribution d'avis, mentions manquantes, questionnaires)
  // infèrent leurs callbacks au lieu de tomber en `any`.
  bloc: ReturnType<typeof calculerBlocExploitation>;
  qualite: {
    qualiteAnnonces: ReturnType<typeof calculerBlocQualite>["qualiteAnnonces"];
    questionnaireSerie: ReturnType<typeof calculerBlocQualite>["questionnaireSerie"];
    avisTendance: PointAvisTendance[];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    [cle: string]: any;
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [cle: string]: any;
}

export function buildSectionExploitation(c: ContexteExploitation) {
  const { t, bloc, indicateurs, scoresIntervenants, nomPrestataire, logementNom, formaterEuros, formaterAvecOptions, LIBELLES_SOURCE_AVIS, CRITERES_QUESTIONNAIRE, LIBELLES_CRITERE, langue } = c;
  const { pourcent, pourcentPrecis, euros, nombre } = c.format;
  const { ticketsOuverts, incidentsUrgents, ticketsPeriodeCount, filsCount, menagesCount, sinistresCount, entretiensCount, mttrJours, messagesNonLus, filsSansLecture, messagesEntrants, messagesSortants, tauxReponseMessages, delaiMoyenReponseMinutes, departsNonConfirmes, menageCoutTotal, menageScores, menageDurees, cautionsMontantTotal, cautionsRetenues, cautionsCapturees, avisPeriodeCount, avisNotes, avisDistribution, avisRepondus, avisDelais, avisParLogementSource, fichesPeriodeCount, fichesVerifiees, nationalites, sejoursSansFiche, tauxCouvertureFiches, sinistresCoutEstime, sinistresIndemnises, etatsTotal, etatsManquants, etatsDegrades, coutRemplacementCentimes, consommablesCount, stocksRuptures, stocksBas, entretienCout, objetsCount, objetsTraites, objetsFrais, taxeSejourCollectee, menagesDetail, incidentsListe, menagesArriveesResume, accesSerrureResume, missionsResume } = bloc;
  const { qualiteAnnonces, questionnairesCount, questionnaireSerie, questionnaireMoyenne, questionnaireCriteres, rgpdResume, auditTotal, auditRgpd, auditTop, avisTendance, taxeSejourAttendue } = c.qualite;
  const menagesArrivees = menagesArriveesResume;
  return {
    exploitation: {
          ticketsOuverts: ticketsOuverts.length,
          incidentsUrgents: incidentsUrgents.length,
          ticketsPeriode: ticketsPeriodeCount,
          mttrJours:
            mttrJours === null
              ? "—"
              : `${nombre(mttrJours)} ${t.uniteJours}`,
          messagesNonLus,
          messagesEntrants,
          messagesSortants,
          tauxReponseMessages: pourcentPrecis(tauxReponseMessages),
          delaiPremiereReponse:
            delaiMoyenReponseMinutes === null
              ? "—"
              : delaiMoyenReponseMinutes < 60
                ? `${delaiMoyenReponseMinutes} min`
                : `${Math.round((delaiMoyenReponseMinutes / 60) * 10) / 10} h`,
          filsSansLecture,
          filsOuverts: filsCount,
          departsNonConfirmes,
          menages: menagesCount,
          menagesFaits: menagesArrivees.faits,
          menagesChecklistsCompletes: menagesArrivees.checklistsCompletes,
          menagesTauxChecklist: pourcentPrecis(
            menagesArrivees.tauxChecklistComplete,
          ),
          menagesRetard: menagesArrivees.apres,
          menagesProblemes: menagesArrivees.problemes,
          menagesTauxRetard: pourcentPrecis(menagesArrivees.tauxRetard),
          menagesRetardDetail: menagesArrivees.lignes
            .filter((ligne: any) => ligne.position === "apres")
            .sort((a: any, b: any) => b.date.localeCompare(a.date))
            .slice(0, 10)
            .map((ligne: any) => ({
              id: ligne.menageId,
              ref: ligne.ref,
              logement: logementNom.get(ligne.logementId) ?? ligne.logementId,
              menageLe: ligne.date,
              arrivee: ligne.arrivee ?? "—",
              statut: ligne.statut,
              checklist: `${ligne.tachesFaites}/${ligne.tachesTotal}`,
            })),
          missions: {
            total: missionsResume.total,
            terminees: missionsResume.terminees,
            preuvesRefusees: missionsResume.preuves.refusees,
            tauxRefus: pourcentPrecis(missionsResume.preuves.tauxRefus),
            dureeMoyenne:
              missionsResume.dureeMoyenneMinutes === null
                ? "—"
                : `${nombre(missionsResume.dureeMoyenneMinutes)} min`,
            ecartMoyen:
              missionsResume.ecartMoyenMinutes === null
                ? "—"
                : `${missionsResume.ecartMoyenMinutes > 0 ? "+" : ""}${nombre(
                    missionsResume.ecartMoyenMinutes,
                  )} min`,
          },
          accesSerrure: {
            total: accesSerrureResume.total,
            actifs: accesSerrureResume.actifs,
            aVenir: accesSerrureResume.aVenir,
            expires: accesSerrureResume.expires,
            revoques: accesSerrureResume.revoques,
            aRenouveler: accesSerrureResume.aRenouveler,
            tauxRevocation: pourcentPrecis(accesSerrureResume.tauxRevocation),
            detail: accesSerrureResume.parLogement.slice(0, 10).map((ligne: any) => ({
              logementId: ligne.logementId,
              logement: logementNom.get(ligne.logementId) ?? ligne.logementId,
              total: ligne.total,
              actifs: ligne.actifs,
              expires: ligne.expires,
              revoques: ligne.revoques,
            })),
          },
          menageCoutTotal: formaterEuros(menageCoutTotal),
          menageScoreMoyen:
            moyenne(menageScores) === null
              ? "—"
              : String(moyenne(menageScores)),
          menageDureeMoyenne:
            moyenne(menageDurees) === null
              ? "—"
              : `${nombre(moyenne(menageDurees)!)} min`,
          menageCoutParSejour:
            indicateurs.sejours > 0
              ? formaterEuros(
                  Math.round(menageCoutTotal / indicateurs.sejours),
                )
              : "—",
          menagesDetail: menagesDetail.map((ligne: any) => ({
            id: ligne.id,
            nom: ligne.nom,
            menages: ligne.menages,
            cout: formaterEuros(ligne.coutCentimes),
            scoreMoyen:
              ligne.scoreMoyen === null ? "—" : String(ligne.scoreMoyen),
            dureeMoyenne:
              ligne.dureeMoyenne === null
                ? "—"
                : `${nombre(ligne.dureeMoyenne)} min`,
          })),
          cautionsMontant: formaterEuros(cautionsMontantTotal),
          cautionsRetenues: formaterEuros(cautionsRetenues),
          cautionsCapturees: formaterEuros(cautionsCapturees),
          tauxCapture:
            cautionsMontantTotal > 0
              ? pourcentPrecis(cautionsCapturees / cautionsMontantTotal)
              : "—",
          avisTotal: avisPeriodeCount,
          avisNoteMoyenne:
            moyenne(avisNotes) === null ? "—" : String(moyenne(avisNotes)),
          avisDistribution,
          avisTendance,
          avisParLogementSource: avisParLogementSource.slice(0, 20).map((ligne: any) => ({
            logementId: ligne.logementId,
            logement: logementNom.get(ligne.logementId) ?? ligne.logementId,
            source: LIBELLES_SOURCE_AVIS[ligne.source],
            nombre: ligne.nombre,
            moyenne:
              ligne.moyenne === null
                ? "—"
                : `${nombre(ligne.moyenne)} / 5`,
            tauxReponse: pourcentPrecis(ligne.tauxReponse),
          })),
    ...buildSectionExploitationQualite(c),
    },
  };
}

export function buildSectionExploitationQualite(c: ContexteExploitation) {
  const { t, bloc, indicateurs, scoresIntervenants, nomPrestataire, logementNom, formaterEuros, formaterAvecOptions, LIBELLES_SOURCE_AVIS, CRITERES_QUESTIONNAIRE, LIBELLES_CRITERE, langue } = c;
  const { pourcent, pourcentPrecis, euros, nombre } = c.format;
  const { ticketsOuverts, incidentsUrgents, ticketsPeriodeCount, filsCount, menagesCount, sinistresCount, entretiensCount, mttrJours, messagesNonLus, filsSansLecture, messagesEntrants, messagesSortants, tauxReponseMessages, delaiMoyenReponseMinutes, departsNonConfirmes, menageCoutTotal, menageScores, menageDurees, cautionsMontantTotal, cautionsRetenues, cautionsCapturees, avisPeriodeCount, avisNotes, avisDistribution, avisRepondus, avisDelais, avisParLogementSource, fichesPeriodeCount, fichesVerifiees, nationalites, sejoursSansFiche, tauxCouvertureFiches, sinistresCoutEstime, sinistresIndemnises, etatsTotal, etatsManquants, etatsDegrades, coutRemplacementCentimes, consommablesCount, stocksRuptures, stocksBas, entretienCout, objetsCount, objetsTraites, objetsFrais, taxeSejourCollectee, menagesDetail, incidentsListe, menagesArriveesResume, accesSerrureResume, missionsResume } = bloc;
  const { qualiteAnnonces, questionnairesCount, questionnaireSerie, questionnaireMoyenne, questionnaireCriteres, rgpdResume, auditTotal, auditRgpd, auditTop, avisTendance, taxeSejourAttendue } = c.qualite;
  const menagesArrivees = menagesArriveesResume;
  void t; void indicateurs; void scoresIntervenants; void nomPrestataire; void logementNom;
  void formaterEuros; void formaterAvecOptions; void LIBELLES_SOURCE_AVIS; void CRITERES_QUESTIONNAIRE; void LIBELLES_CRITERE; void langue;
  void pourcent; void pourcentPrecis; void euros; void nombre;
  void ticketsOuverts; void incidentsUrgents; void ticketsPeriodeCount; void filsCount; void menagesCount; void sinistresCount; void entretiensCount;
  void mttrJours; void messagesNonLus; void filsSansLecture; void messagesEntrants; void messagesSortants; void tauxReponseMessages; void delaiMoyenReponseMinutes;
  void departsNonConfirmes; void menageScores; void menageDurees; void cautionsRetenues; void cautionsCapturees;
  void avisPeriodeCount; void avisNotes; void avisDelais; void fichesVerifiees; void sejoursSansFiche;
  void stocksRuptures; void stocksBas; void objetsTraites; void objetsFrais; void menagesArrivees;
  return {
        qualiteAnnonces: {
          total: qualiteAnnonces.totalLogements,
          publies: qualiteAnnonces.publies,
          complets: qualiteAnnonces.complets,
          scoreMoyen:
            qualiteAnnonces.scoreMoyen === null
              ? "—"
              : `${nombre(qualiteAnnonces.scoreMoyen)} %`,
          manquantesTotal: qualiteAnnonces.mentions.reduce(
            (total: number, mention) => total + mention.manquantes,
            0,
          ),
          mentions: qualiteAnnonces.mentions.map((mention) => ({
            code: mention.code,
            libelle: mention.libelle,
            manquantes: mention.manquantes,
            total: mention.total,
            taux:
              mention.total > 0
                ? pourcentPrecis(mention.manquantes / mention.total)
                : "—",
          })),
          lignes: qualiteAnnonces.lignes.slice(0, 12).map((ligne: any) => ({
            id: ligne.id,
            nom: ligne.nom,
            publication: ligne.publication,
            score: `${ligne.pourcentage} %`,
            dpeGes: ligne.dpeGes ? "✓" : "—",
            enregistrement: ligne.enregistrement ? "✓" : "—",
            manquantes:
              ligne.manquantes.map((mention: any) => mention.libelle).join(", ") ||
              "—",
          })),
          autres: Math.max(0, qualiteAnnonces.lignes.length - 12),
        },
        rgpd: {
          actifs: rgpdResume.actifs,
          documentes: rgpdResume.documentes,
          pourcentage: `${rgpdResume.pourcentage} %`,
          complet: rgpdResume.complet,
          manquantsNombre: rgpdResume.manquants.length,
          manquants:
            rgpdResume.manquants.map((traitement: any) => traitement.finalite).join(", ") ||
            "—",
          auditTotal,
          auditRgpd,
          auditFamilles: auditTop.map((famille: any) => ({
            famille: famille.famille,
            nombre: famille.nombre,
          })),
        },
        questionnaires: {
          total: questionnairesCount,
          moyenne:
            questionnaireMoyenne === null
              ? "—"
              : `${nombre(Math.round(questionnaireMoyenne * 10) / 10)} / 5`,
          criteres: CRITERES_QUESTIONNAIRE.map((critere: any) => ({
            code: critere,
            libelle: LIBELLES_CRITERE[critere],
            moyenne:
              questionnaireCriteres[critere] === null
                ? "—"
                : `${nombre(
                    Math.round(questionnaireCriteres[critere]! * 10) / 10,
                  )} / 5`,
          })),
          serie: questionnaireSerie.map((point) => ({
            mois: point.mois,
            libelle: formaterAvecOptions(new Date(`${point.mois}-15T12:00:00Z`), langue, {
              month: "short",
              year: "2-digit",
              timeZone: "UTC",
            }),
            reponses: point.reponses,
            moyenne:
              point.moyenne === null
                ? "—"
                : `${nombre(Math.round(point.moyenne * 10) / 10)} / 5`,
            valeur: point.moyenne ?? 0,
          })),
        },
        avisTauxReponse:
          avisPeriodeCount > 0
            ? pourcentPrecis(avisRepondus / avisPeriodeCount)
            : "—",
        avisDelaiReponse:
          moyenne(avisDelais) === null
            ? "—"
            : `${nombre(moyenne(avisDelais)!)} ${t.uniteJours}`,
        nationalites: nationalites.map((nationalite: any) => ({
          nationalite: nationalite.nationalite,
          nombre: nationalite.nombre,
          part: pourcent(nationalite.part),
        })),
        fichesTotal: fichesPeriodeCount,
        fichesVerifiees,
        fichesTaux:
          fichesPeriodeCount > 0
            ? pourcentPrecis(fichesVerifiees / fichesPeriodeCount)
            : "—",
        fichesManquantes: sejoursSansFiche,
        tauxCouvertureFiches: pourcentPrecis(tauxCouvertureFiches),
        taxeSejour: formaterEuros(taxeSejourCollectee),
        taxeSejourAttendue:
          taxeSejourAttendue === null
            ? "—"
            : formaterEuros(taxeSejourAttendue),
        taxeSejourEcart:
          taxeSejourAttendue === null
            ? "—"
            : formaterEuros(taxeSejourCollectee - taxeSejourAttendue),
        sinistresTotal: sinistresCount,
        sinistresCoutEstime: formaterEuros(sinistresCoutEstime),
        sinistresIndemnises: formaterEuros(sinistresIndemnises),
        etatsTotal: etatsTotal,
        etatsManquants,
        etatsDegrades,
        coutRemplacement: formaterEuros(coutRemplacementCentimes),
        stocksTotal: consommablesCount,
        stocksRuptures,
        stocksBas,
        entretiensTotal: entretiensCount,
        entretienCout: formaterEuros(entretienCout),
        objetsTotal: objetsCount,
        objetsTraites,
        objetsFrais: formaterEuros(objetsFrais),
        intervenants: scoresIntervenants.slice(0, 5).map((score: any) => ({
          id: score.userId,
          nom: nomPrestataire.get(score.userId) ?? score.userId,
          interventions: score.interventions,
          score: score.score === null ? "—" : `${score.score}/100`,
          qualite: score.qualite === null ? "—" : `${score.qualite} %`,
          ponctualite:
            score.ponctualite === null ? "—" : `${score.ponctualite} %`,
        })),
        incidents: incidentsListe,
  };
}
