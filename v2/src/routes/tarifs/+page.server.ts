import {
  bornerCa,
  bornerLogements,
  OFFRES,
  PRIX_PILOTAGE_LOGEMENT_CENTIMES,
  simulerOffre,
  type CodeOffre,
} from "@/domain/offres";
import { comparerPrixDirectOta } from "@/domain/comparateur-direct-ota";
import { calculerEconomieOta } from "@/domain/economie-ota";
import { formaterEuros, formaterNombreAvecOptions } from "@/lib/i18n/formater";
import { formaterMessage as tf } from "@/lib/i18n/message";
import { catalogueInvite } from "@/lib/i18n/catalogues/invite";
import { langueRequetePublique } from "@/lib/server/langue";
import type { PageServerLoad } from "./$types";

/** Montant en euros selon la langue (le domaine `euros` est figé en fr-FR). */
function eurosLocalises(centimes: number, langue: string): string {
  return formaterNombreAvecOptions(centimes / 100, langue, {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: centimes % 100 === 0 ? 0 : 2,
  });
}

function nombre(valeur: string | null, defaut: number): number {
  const parse = Number.parseInt(valeur ?? "", 10);
  return Number.isFinite(parse) ? parse : defaut;
}

export const load: PageServerLoad = (event) => {
  const { url } = event;
  const langue = langueRequetePublique(event);
  const t = catalogueInvite(langue).tarifs;
  const logements = bornerLogements(nombre(url.searchParams.get("logements"), 1));
  // `ca` est saisi en euros dans le formulaire ; le domaine raisonne en centimes.
  const caEuros = Math.min(
    1_000_000,
    Math.max(0, nombre(url.searchParams.get("ca"), 2_500)),
  );
  const caMensuelCentimes = bornerCa(caEuros * 100);

  const prixNuitEuros = Math.min(
    5_000,
    Math.max(1, nombre(url.searchParams.get("prix"), 120)),
  );
  const nuitsParAn = Math.min(
    365,
    Math.max(1, nombre(url.searchParams.get("nuits"), 120)),
  );
  const commissionPct = Math.min(
    50,
    Math.max(0, nombre(url.searchParams.get("commission"), 15)),
  );
  const economieBrute = calculerEconomieOta({
    prixNuitCentimes: prixNuitEuros * 100,
    nuitsParAn,
    commissionBp: commissionPct * 100,
    abonnementMensuelCentimes:
      PRIX_PILOTAGE_LOGEMENT_CENTIMES * logements,
  });

  const prixDirectEuros = Math.min(
    10_000,
    Math.max(0, nombre(url.searchParams.get("prixDirect"), 900)),
  );
  const prixOtaEuros = Math.min(
    10_000,
    Math.max(0, nombre(url.searchParams.get("prixOta"), 1_000)),
  );
  const comparaison = comparerPrixDirectOta(
    prixDirectEuros * 100,
    prixOtaEuros * 100,
  );

  /**
   * Libellés tarifs d'une offre, résolus par code pour garder le typage strict
   * (les clés dynamiques `offre${code}Inclus${rang}` ne sont pas indexables).
   */
  const libelleOffre = (
    code: CodeOffre,
  ): { accroche: string; description: string; inclus: string[] } => {
    switch (code) {
      case "FULL":
        return {
          accroche: t.offreFULLAccroche,
          description: t.offreFULLDescription,
          inclus: [t.offreFULLInclus1, t.offreFULLInclus2, t.offreFULLInclus3, t.offreFULLInclus4],
        };
      case "PILOTAGE":
        return {
          accroche: t.offrePILOTAGEAccroche,
          description: t.offrePILOTAGEDescription,
          inclus: [
            t.offrePILOTAGEInclus1,
            t.offrePILOTAGEInclus2,
            t.offrePILOTAGEInclus3,
            t.offrePILOTAGEInclus4,
          ],
        };
      case "KIT":
        return {
          accroche: t.offreKITAccroche,
          description: t.offreKITDescription,
          inclus: [t.offreKITInclus1, t.offreKITInclus2, t.offreKITInclus3, t.offreKITInclus4],
        };
    }
  };

  const cleNoteOffre = (
    code: CodeOffre,
    simulation: { mensuelCentimes: number; note: string },
  ): "notePlancher" | "noteFull25" | "notePilotage" | "noteKit" => {
    if (code === "FULL") {
      return simulation.note.includes("Plancher") ? "notePlancher" : "noteFull25";
    }
    if (code === "PILOTAGE") return "notePilotage";
    return "noteKit";
  };

  return {
    langue,
    t,
    logements,
    caMensuelCentimes,
    caEuros: Math.round(caMensuelCentimes / 100),
    caBrutFormate: formaterEuros(caMensuelCentimes, langue),
    economie: {
      prixNuitEuros,
      nuitsParAn,
      commissionPct,
      caAnnuel: eurosLocalises(economieBrute.caAnnuelCentimes, langue),
      commissionAnnuelle: eurosLocalises(economieBrute.commissionAnnuelleCentimes, langue),
      abonnementAnnuel: eurosLocalises(economieBrute.abonnementAnnuelCentimes, langue),
      economieAnnuelle: eurosLocalises(economieBrute.economieAnnuelleCentimes, langue),
      rentable: economieBrute.economieAnnuelleCentimes > 0,
    },
    comparateur: {
      prixDirectEuros,
      prixOtaEuros,
      difference: eurosLocalises(Math.abs(comparaison.differenceCentimes), langue),
      pourcentage: Math.abs(comparaison.pourcentage),
      moinsCher: comparaison.moinsCher,
      egal: comparaison.moinsCher === "egal",
    },
    simulations: OFFRES.map((offre) => {
      const simulation = simulerOffre(offre.code, { logements, caMensuelCentimes });
      const libelles = libelleOffre(offre.code);
      return {
        code: offre.code,
        simulation,
        accroche: libelles.accroche,
        description: libelles.description,
        inclus: libelles.inclus,
        mensuelFormate: eurosLocalises(simulation.mensuelCentimes, langue),
        note: tf(t[cleNoteOffre(offre.code, simulation)], {
          n: logements,
        }),
      };
    }),
    simulationsFormatees: OFFRES.map((offre) => {
      const simulation = simulerOffre(offre.code, {
        logements,
        caMensuelCentimes,
      });
      return {
        code: offre.code,
        nom: offre.nom,
        mensuel: eurosLocalises(simulation.mensuelCentimes, langue),
        annuel: eurosLocalises(simulation.annuelCentimes, langue),
        note: tf(t[cleNoteOffre(offre.code, simulation)], {
          n: logements,
        }),
      };
    }),
  };
};
