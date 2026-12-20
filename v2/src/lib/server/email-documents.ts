/**
 * E-mails documents (facture, relance, relevé propriétaire) — spec 010.
 *
 * Même mécanisme que les e-mails voyageur : libellés dans le catalogue
 * invité, dates et montants via `Intl`, langue persistée sur le destinataire.
 */
import type { EmailMessage } from "@/application/ports/email";
import type { Facture } from "@/domain/facture";
import { langueInfo } from "@/domain/langue";
import { catalogueInvite } from "@/lib/i18n/catalogues/invite";
import { formaterDate, formaterEuros } from "@/lib/i18n/formater";
import { formaterMessage } from "@/lib/i18n/message";

type LibellesDocuments = ReturnType<typeof catalogueInvite>["emailsProprietaires"];

function message(
  modele: string,
  valeurs: Record<string, string | number>,
  langue: string,
): string {
  return formaterMessage(modele, valeurs, langueInfo(langue).intl);
}

function bonjour(nom: string | null | undefined, langue: string): string {
  const libelles = catalogueInvite(langue).emails;
  // Les factures antérieures peuvent ne pas porter de nom : le type du
  // domaine ne le dit pas, la base le permet encore.
  const propre = (nom ?? "").trim();
  return propre
    ? message(libelles.bonjour, { nom: propre }, langue)
    : catalogueInvite(langue).emailsProprietaires.bonjourSansNom;
}

function statutLabel(statut: Facture["statut"], libelles: LibellesDocuments): string {
  if (statut === "brouillon") return libelles.statutBrouillon;
  if (statut === "emise") return libelles.statutEmise;
  if (statut === "payee") return libelles.statutPayee;
  return libelles.statutAnnulee;
}

export interface DonneesEmailFacture {
  numero: string;
  clientNom: string;
  montantTtcCentimes: number;
  dateEmission: string;
  echeance: string | null;
  statut: Facture["statut"];
  lien: string;
  tenantNom: string;
}

export function messageFacture(
  donnees: DonneesEmailFacture,
  langue = "fr",
): EmailMessage {
  const libelles = catalogueInvite(langue).emailsProprietaires;
  return {
    to: "",
    subject: message(
      libelles.factureSujet,
      { numero: donnees.numero, tenant: donnees.tenantNom },
      langue,
    ),
    text: [
      bonjour(donnees.clientNom, langue),
      "",
      message(
        libelles.factureIntro,
        {
          numero: donnees.numero,
          montant: formaterEuros(donnees.montantTtcCentimes, langue),
        },
        langue,
      ),
      donnees.lien,
      "",
      message(
        libelles.factureDate,
        { date: formaterDate(donnees.dateEmission, langue) },
        langue,
      ),
      ...(donnees.echeance
        ? [
            message(
              libelles.factureEcheance,
              { date: formaterDate(donnees.echeance, langue) },
              langue,
            ),
          ]
        : []),
      message(
        libelles.factureStatut,
        { statut: statutLabel(donnees.statut, libelles) },
        langue,
      ),
      "",
      libelles.factureValable,
      "",
      donnees.tenantNom,
    ].join("\n"),
  };
}

export function messageRelanceFacture(
  donnees: Pick<
    DonneesEmailFacture,
    "numero" | "clientNom" | "montantTtcCentimes" | "echeance" | "lien" | "tenantNom"
  >,
  langue = "fr",
): EmailMessage {
  const libelles = catalogueInvite(langue).emailsProprietaires;
  return {
    to: "",
    subject: message(
      libelles.relanceSujet,
      { numero: donnees.numero, tenant: donnees.tenantNom },
      langue,
    ),
    text: [
      bonjour(donnees.clientNom, langue),
      "",
      message(
        libelles.relanceIntro,
        {
          numero: donnees.numero,
          montant: formaterEuros(donnees.montantTtcCentimes, langue),
        },
        langue,
      ),
      libelles.relanceConsulter,
      donnees.lien,
      "",
      ...(donnees.echeance
        ? [
            message(
              libelles.factureEcheance,
              { date: formaterDate(donnees.echeance, langue) },
              langue,
            ),
            "",
          ]
        : []),
      libelles.relanceMerci,
      "",
      donnees.tenantNom,
    ].join("\n"),
  };
}

export interface DonneesEmailReleve {
  proprietaireNom: string;
  periode: string;
  tenantNom?: string;
}

export function messageReleve(
  donnees: DonneesEmailReleve,
  langue = "fr",
): EmailMessage {
  const libelles = catalogueInvite(langue).emailsProprietaires;
  return {
    to: "",
    subject: message(libelles.releveSujet, { periode: donnees.periode }, langue),
    text: [
      bonjour(donnees.proprietaireNom, langue),
      "",
      message(
        libelles.releveIntro,
        { periode: donnees.periode },
        langue,
      ),
      "",
      libelles.releveCordialement,
      donnees.tenantNom ?? "LCD Parc",
    ].join("\n"),
  };
}
