import type { EmailMessage } from "@/application/ports/email";
import { langueInfo } from "@/domain/langue";
import { catalogueInvite } from "@/lib/i18n/catalogues/invite";
import { formaterDate, formaterEuros } from "@/lib/i18n/formater";
import { formaterMessage } from "@/lib/i18n/message";

export interface EcheanceEmail {
  type: string;
  montantCentimes: number;
  exigibleLe: string;
}

export interface DonneesEmailReservation {
  ref: string;
  clientNom: string;
  logementNom: string;
  debut: string;
  fin: string;
  voyageurs: number;
  totalCentimes: number;
  acompteCentimes: number;
  soldeCentimes: number;
  lienGestion: string;
  echeances?: EcheanceEmail[];
}

type LibellesEmail = ReturnType<typeof catalogueInvite>["emails"];

/**
 * Libellé d'échéance localisé ; un type inconnu (import OTA) reste affiché
 * tel quel plutôt que traduit de travers.
 */
export function libelleEcheance(type: string, langue = "fr"): string {
  const libelles = catalogueInvite(langue).emails;
  if (type === "acompte") return libelles.echeanceAcompte;
  if (type === "solde") return libelles.echeanceSolde;
  if (type === "caution") return libelles.echeanceCaution;
  return type;
}

function message(
  libelles: LibellesEmail,
  modele: string,
  valeurs: Record<string, string | number>,
  langue: string,
): string {
  return formaterMessage(modele, valeurs, langueInfo(langue).intl);
}

function euros(montantCentimes: number, langue: string): string {
  return formaterEuros(montantCentimes, langue);
}

function date(iso: string, langue: string): string {
  return iso ? formaterDate(iso, langue) : iso;
}

/**
 * Lien de gestion voyageur : signé par HMAC côté route, jamais devinable.
 * Le chemin reste stable pour survivre aux changements d'UI.
 */
export function lienGestion(
  baseUrl: string,
  ref: string,
  tenantSlug: string,
  langue = "fr",
): string {
  const base = baseUrl.replace(/\/+$/, "");
  const suffixe =
    langue && langue !== "fr" ? `&lang=${encodeURIComponent(langue)}` : "";
  return `${base}/reserver/${encodeURIComponent(ref)}?tenant=${encodeURIComponent(tenantSlug)}${suffixe}`;
}

export function messageConfirmation(
  donnees: DonneesEmailReservation,
  langue = "fr",
): EmailMessage {
  const libelles = catalogueInvite(langue).emails;
  const echeances = (donnees.echeances ?? [])
    .map((echeance) =>
      message(
        libelles,
        libelles.confirmationEcheanceLigne,
        {
          libelle: libelleEcheance(echeance.type, langue),
          montant: euros(echeance.montantCentimes, langue),
          date: date(echeance.exigibleLe, langue),
        },
        langue,
      ),
    )
    .join("\n");

  const texte = [
    message(libelles, libelles.bonjour, { nom: donnees.clientNom }, langue),
    "",
    message(
      libelles,
      libelles.confirmationIntro,
      { ref: donnees.ref, logement: donnees.logementNom },
      langue,
    ),
    message(
      libelles,
      libelles.confirmationDates,
      {
        debut: date(donnees.debut, langue),
        fin: date(donnees.fin, langue),
        voyageurs: donnees.voyageurs,
      },
      langue,
    ),
    "",
    message(
      libelles,
      libelles.confirmationTotal,
      { total: euros(donnees.totalCentimes, langue) },
      langue,
    ),
    message(
      libelles,
      libelles.confirmationAcompte,
      { montant: euros(donnees.acompteCentimes, langue) },
      langue,
    ),
    message(
      libelles,
      libelles.confirmationSolde,
      { montant: euros(donnees.soldeCentimes, langue) },
      langue,
    ),
    ...(echeances ? ["", libelles.confirmationEcheances, echeances] : []),
    "",
    message(
      libelles,
      libelles.confirmationGerer,
      { lien: donnees.lienGestion },
      langue,
    ),
    "",
    libelles.aBientot,
  ].join("\n");

  return {
    to: "",
    subject: message(
      libelles,
      libelles.confirmationSujet,
      { ref: donnees.ref, logement: donnees.logementNom },
      langue,
    ),
    text: texte,
  };
}

export function messageRelancePaiement(
  donnees: DonneesEmailReservation,
  echeance: EcheanceEmail,
  joursRestants: number,
  langue = "fr",
): EmailMessage {
  const libelles = catalogueInvite(langue).emails;
  const quand =
    joursRestants < 0
      ? message(
          libelles,
          libelles.relanceEnRetard,
          { jours: Math.abs(joursRestants) },
          langue,
        )
      : joursRestants === 0
        ? libelles.relanceAujourdhui
        : message(
            libelles,
            libelles.relanceSous,
            { jours: joursRestants },
            langue,
          );

  return {
    to: "",
    subject: message(
      libelles,
      libelles.relanceSujet,
      {
        ref: donnees.ref,
        libelle: libelleEcheance(echeance.type, langue),
        quand,
      },
      langue,
    ),
    text: [
      message(libelles, libelles.bonjour, { nom: donnees.clientNom }, langue),
      "",
      message(
        libelles,
        libelles.relanceIntro,
        {
          ref: donnees.ref,
          logement: donnees.logementNom,
          debut: date(donnees.debut, langue),
          fin: date(donnees.fin, langue),
          libelle: libelleEcheance(echeance.type, langue),
          montant: euros(echeance.montantCentimes, langue),
          quand,
        },
        langue,
      ),
      "",
      message(
        libelles,
        libelles.relancePayer,
        { lien: donnees.lienGestion },
        langue,
      ),
      "",
      libelles.relanceIgnore,
    ].join("\n"),
  };
}

export function messageAnnulation(
  donnees: DonneesEmailReservation,
  montantRembourseCentimes: number,
  motif?: string,
  langue = "fr",
): EmailMessage {
  const libelles = catalogueInvite(langue).emails;
  return {
    to: "",
    subject: message(
      libelles,
      libelles.annulationSujet,
      { ref: donnees.ref },
      langue,
    ),
    text: [
      message(libelles, libelles.bonjour, { nom: donnees.clientNom }, langue),
      "",
      message(
        libelles,
        libelles.annulationIntro,
        {
          ref: donnees.ref,
          logement: donnees.logementNom,
          debut: date(donnees.debut, langue),
          fin: date(donnees.fin, langue),
        },
        langue,
      ),
      message(
        libelles,
        libelles.annulationRembourse,
        { montant: euros(montantRembourseCentimes, langue) },
        langue,
      ),
      ...(motif
        ? ["", message(libelles, libelles.annulationMotif, { motif }, langue)]
        : []),
      "",
      libelles.aBientot,
    ].join("\n"),
  };
}

export function messagePanierAbandonne(
  donnees: Pick<
    DonneesEmailReservation,
    "ref" | "clientNom" | "logementNom" | "debut" | "fin" | "lienGestion"
  >,
  langue = "fr",
): EmailMessage {
  const libelles = catalogueInvite(langue).emails;
  return {
    to: "",
    subject: message(
      libelles,
      libelles.panierSujet,
      { ref: donnees.ref, logement: donnees.logementNom },
      langue,
    ),
    text: [
      message(libelles, libelles.bonjour, { nom: donnees.clientNom }, langue),
      "",
      message(
        libelles,
        libelles.panierIntro,
        {
          ref: donnees.ref,
          logement: donnees.logementNom,
          debut: date(donnees.debut, langue),
          fin: date(donnees.fin, langue),
        },
        langue,
      ),
      "",
      message(
        libelles,
        libelles.panierReprendre,
        { lien: donnees.lienGestion },
        langue,
      ),
      "",
      libelles.aBientot,
    ].join("\n"),
  };
}

/** Message de demande d'avis à J+7, localisé. */
export function messageDemandeAvis(
  donnees: Pick<DonneesEmailReservation, "clientNom" | "lienGestion">,
  langue = "fr",
): EmailMessage {
  const libelles = catalogueInvite(langue).emails;
  return {
    to: "",
    subject: libelles.avisSujet,
    text: [
      message(libelles, libelles.bonjour, { nom: donnees.clientNom }, langue),
      "",
      libelles.avisIntro,
      "",
      donnees.lienGestion,
      "",
      libelles.avisProbleme,
      "",
      libelles.aBientot,
    ].join("\n"),
  };
}

/** Envoie un message préparé ; le destinataire est complété ici. */ export async function envoyerEmailReservation(
  email: { envoyer: (message: EmailMessage) => Promise<void> },
  message: EmailMessage,
  destinataire: string,
): Promise<void> {
  await email.envoyer({ ...message, to: destinataire });
}
