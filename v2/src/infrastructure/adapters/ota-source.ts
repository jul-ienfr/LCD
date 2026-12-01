import type { OtaSource, SejourOta } from "@/application/ports/ota";
import { estCalendrierIcs, parserIcs } from "@/domain/ics";
import { creerRecuperateurIcs } from "./recuperateur-ics";
import type { RecuperateurIcs } from "@/application/ports/flux-ics-repository";

/**
 * Adapter OTA/ICS : un flux iCal public (Airbnb, Booking, Abritel…) devient
 * une liste de séjours. C'est le seul canal OTA ouvert sans contrat
 * partenaire, et c'est celui que le produit utilise réellement (canaux
 * d'import par logement).
 *
 * Le réseau passe par `RecuperateurIcs` (timeouts, redirections bornées,
 * taille plafonnée, ETag) : cet adapter ne fait que traduire un calendrier en
 * séjours et ne décide de rien.
 */

export interface OptionsOtaSource {
  /** Flux par code logement : `{ "studio-nice": "https://…/calendar.ics" }`. */
  flux: Record<string, string>;
  /** Source affichée dans `SejourOta.source` (défaut : `ics`). */
  source?: string;
  recuperateur?: RecuperateurIcs;
}

const JOUR_MS = 86_400_000;

function jourDe(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Traduit un calendrier en séjours compris dans la fenêtre demandée.
 * Un blocage n'est pas un séjour : il n'est jamais converti en réservation.
 */
export function sejoursDepuisIcs(
  ics: string,
  logementCode: string,
  depuis: Date,
  jusqua: Date,
  source = "ics",
): SejourOta[] {
  if (!estCalendrierIcs(ics)) {
    throw new Error("Flux OTA invalide : VCALENDAR absent.");
  }
  const debutFenetre = jourDe(depuis);
  const finFenetre = jourDe(jusqua);
  return parserIcs(ics)
    .evenements.filter(
      (evenement) =>
        evenement.type === "reservation" &&
        evenement.fin > debutFenetre &&
        evenement.debut < finFenetre,
    )
    .map((evenement) => ({
      ref: evenement.ref,
      logementCode,
      debut: evenement.debut,
      fin: evenement.fin,
      voyageurs: evenement.voyageurs,
      montantCentimes: evenement.montantCentimes,
      source,
    }));
}

/** Nombre de nuits d'un séjour (borné, jamais négatif). */
export function nuits(sejour: SejourOta): number {
  const debut = Date.parse(`${sejour.debut}T00:00:00Z`);
  const fin = Date.parse(`${sejour.fin}T00:00:00Z`);
  if (!Number.isFinite(debut) || !Number.isFinite(fin)) return 0;
  return Math.max(0, Math.round((fin - debut) / JOUR_MS));
}

export function creerOtaSource(options: OptionsOtaSource): OtaSource {
  const recuperateur = options.recuperateur ?? creerRecuperateurIcs();
  const source = options.source ?? "ics";

  return {
    async lireSejours(depuis, jusqua): Promise<SejourOta[]> {
      if (Number.isNaN(depuis.getTime()) || Number.isNaN(jusqua.getTime())) {
        throw new Error("Fenêtre OTA invalide : dates illisibles.");
      }
      if (depuis >= jusqua) {
        throw new Error("Fenêtre OTA invalide : début après la fin.");
      }
      const sejours: SejourOta[] = [];
      for (const [logementCode, url] of Object.entries(options.flux)) {
        const reponse = await recuperateur.recuperer(url);
        // Un 304 (non modifié) n'apporte aucun séjour : le calendrier local
        // reste la référence, rien n'est inventé.
        if (reponse.nonModifie || !reponse.texte) continue;
        sejours.push(
          ...sejoursDepuisIcs(
            reponse.texte,
            logementCode,
            depuis,
            jusqua,
            source,
          ),
        );
      }
      return sejours.sort((a, b) =>
        a.debut === b.debut ? a.ref.localeCompare(b.ref) : a.debut < b.debut ? -1 : 1,
      );
    },
  };
}
