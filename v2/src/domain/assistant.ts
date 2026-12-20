import { contientCodeSensible } from "./message-voyageur";
import type { TypeMessageVoyageur } from "./message-voyageur";
import { ErreurMetier } from "./erreurs";

export type IntentionAssistant =
  | "arrivee"
  | "depart"
  | "retard"
  | "menage"
  | "avis";
export type TonAssistant = "chaleureux" | "neutre" | "concis";
export type NiveauModele = "local" | "standard" | "premium";

export const INTENTIONS_ASSISTANT: readonly IntentionAssistant[] = [
  "arrivee",
  "depart",
  "retard",
  "menage",
  "avis",
];

export const LIBELLES_INTENTION: Record<IntentionAssistant, string> = {
  arrivee: "Message d’arrivée",
  depart: "Consignes de départ",
  retard: "Retard ou imprévu",
  menage: "Ménage et linge",
  avis: "Demande d’avis",
};

export const TONS_ASSISTANT: readonly TonAssistant[] = [
  "chaleureux",
  "neutre",
  "concis",
];

export const LIBELLES_TON: Record<TonAssistant, string> = {
  chaleureux: "Chaleureux",
  neutre: "Neutre",
  concis: "Concis",
};

export const DETAILS_ASSISTANT_MAX = 400;
export const VOYAGEUR_ASSISTANT_MAX = 80;
export const MOTS_BROUILLON_MAX = 80;
export const QUOTA_ASSISTANT_MENSUEL = 100;
export const BUDGET_ASSISTANT_MENSUEL_CENTIMES = 1_000;
export const QUOTA_ASSISTANT_HEURE = 20;

export const MODELES: Record<NiveauModele, string> = {
  local: "local-léger",
  standard: "standard",
  premium: "premium",
};

export const COUT_ESTIME_CENTIMES: Record<NiveauModele, number> = {
  local: 0,
  standard: 2,
  premium: 8,
};

export function intentionValide(
  valeur: string,
): valeur is IntentionAssistant {
  return (INTENTIONS_ASSISTANT as readonly string[]).includes(valeur);
}

export function tonValide(valeur: string): valeur is TonAssistant {
  return (TONS_ASSISTANT as readonly string[]).includes(valeur);
}

export type CodeRaisonRoutage =
  | "local"
  | "sensible"
  | "chaleureux"
  | "premium";

export interface Routage {
  niveau: NiveauModele;
  modele: string;
  raison: string;
  raisonCode: CodeRaisonRoutage;
  coutEstimeCentimes: number;
}

export function routerModele(
  intention: IntentionAssistant,
  ton: TonAssistant,
): Routage {
  let niveau: NiveauModele = "local";
  let raison = "Message court et factuel : le modèle local suffit.";
  let raisonCode: CodeRaisonRoutage = "local";

  if (intention === "avis" || intention === "retard") {
    niveau = "standard";
    raison = "Message sensible (relation ou imprévu) : ton à soigner.";
    raisonCode = "sensible";
  }
  if (ton === "chaleureux" && intention !== "menage") {
    niveau = "standard";
    raison = "Ton chaleureux demandé : passage par le modèle standard.";
    raisonCode = "chaleureux";
  }
  if (intention === "avis" && ton === "chaleureux") {
    niveau = "premium";
    raison = "Relance d’avis personnalisée : modèle premium pour la nuance.";
    raisonCode = "premium";
  }

  return {
    niveau,
    modele: MODELES[niveau],
    raison,
    raisonCode,
    coutEstimeCentimes: COUT_ESTIME_CENTIMES[niveau],
  };
}

export function construireInvite(input: {
  intention: IntentionAssistant;
  ton: TonAssistant;
  logement: string;
  voyageur: string;
  details: string;
}): string {
  const logement = input.logement.trim();
  if (!logement) {
    throw new ErreurMetier(
      "ASSISTANT_INVALIDE",
      "Le logement est requis pour rédiger un brouillon.",
    );
  }
  const voyageur = input.voyageur.trim();
  if (voyageur.length > VOYAGEUR_ASSISTANT_MAX) {
    throw new ErreurMetier(
      "ASSISTANT_INVALIDE",
      `Le prénom du voyageur est limité à ${VOYAGEUR_ASSISTANT_MAX} caractères.`,
    );
  }
  const details = input.details.trim();
  if (details.length > DETAILS_ASSISTANT_MAX) {
    throw new ErreurMetier(
      "ASSISTANT_INVALIDE",
      `Les détails sont limités à ${DETAILS_ASSISTANT_MAX} caractères.`,
    );
  }
  if (contientCodeSensible(details)) {
    throw new ErreurMetier(
      "ASSISTANT_INVALIDE",
      "Ne jamais inclure de code d’accès (PIN) dans un brouillon.",
    );
  }

  return [
    "Tu rédiges un message pour un voyageur d’une location courte durée.",
    `Intention : ${LIBELLES_INTENTION[input.intention]}.`,
    `Ton : ${LIBELLES_TON[input.ton]}.`,
    `Logement : ${logement}.`,
    voyageur ? `Voyageur : ${voyageur}.` : "",
    details ? `Éléments à intégrer : ${details}.` : "",
    "Contraintes : français, 80 mots maximum, aucune donnée sensible,",
    "aucun code d’accès, aucun prix non confirmé, pas d’emoji.",
    "Réponds uniquement par le message final.",
  ]
    .filter(Boolean)
    .join("\n");
}

export function typeMessageDepuisIntention(
  intention: IntentionAssistant,
): TypeMessageVoyageur {
  if (intention === "arrivee") return "arrivee";
  if (intention === "depart") return "depart";
  return "autre";
}

export interface MessageHistoriqueAssistant {
  sens: "entrant" | "sortant";
  contenu: string;
}

export const HISTORIQUE_ASSISTANT_MAX = 6;
const HISTORIQUE_MESSAGE_CARACTERES_MAX = 400;

function masquerCodes(texte: string): string {
  return texte.replace(/\b\d{4,8}\b/g, "[code masqué]");
}

/**
 * Invite contextualisée par les derniers échanges du fil. L'historique est
 * borné et les suites de chiffres sont masquées pour ne jamais envoyer un
 * code d'accès au modèle.
 */
export function construireInviteFil(input: {
  intention: IntentionAssistant;
  ton: TonAssistant;
  logement: string;
  voyageur: string;
  details: string;
  historique: readonly MessageHistoriqueAssistant[];
}): string {
  const base = construireInvite(input);
  const historique = input.historique
    .slice(-HISTORIQUE_ASSISTANT_MAX)
    .map((message) => {
      const auteur = message.sens === "entrant" ? "Voyageur" : "Hôte";
      const contenu = masquerCodes(
        message.contenu.replace(/\s+/g, " ").trim(),
      ).slice(0, HISTORIQUE_MESSAGE_CARACTERES_MAX);
      return `${auteur} : ${contenu}`;
    })
    .filter((ligne) => !ligne.endsWith(": "));

  if (historique.length === 0) return base;

  return [
    base,
    "",
    "Historique récent du fil :",
    ...historique,
    "Réponds au dernier message du voyageur en tenant compte de cet historique.",
  ].join("\n");
}

export function compterMots(texte: string): number {
  const propre = texte.trim();
  return propre ? propre.split(/\s+/).length : 0;
}

export interface ConsommationMois {
  nombre: number;
  coutCentimes: number;
}

export function debutMois(maintenant = new Date()): Date {
  return new Date(maintenant.getFullYear(), maintenant.getMonth(), 1);
}

export function budgetAssistantAutorise(
  consomme: ConsommationMois,
  coutSupplementaire: number,
): { autorise: boolean; raison: string } {
  if (consomme.nombre >= QUOTA_ASSISTANT_MENSUEL) {
    return {
      autorise: false,
      raison: `Quota mensuel de ${QUOTA_ASSISTANT_MENSUEL} brouillons atteint.`,
    };
  }
  const total = consomme.coutCentimes + Math.max(0, coutSupplementaire);
  if (total > BUDGET_ASSISTANT_MENSUEL_CENTIMES) {
    return {
      autorise: false,
      raison: `Budget mensuel de ${(BUDGET_ASSISTANT_MENSUEL_CENTIMES / 100).toFixed(2).replace(".", ",")} € atteint.`,
    };
  }
  return { autorise: true, raison: "" };
}

export function quotaHoraireAutorise(nombreDerniereHeure: number): {
  autorise: boolean;
  raison: string;
} {
  if (nombreDerniereHeure >= QUOTA_ASSISTANT_HEURE) {
    return {
      autorise: false,
      raison: `Trop d’enregistrements en une heure (${QUOTA_ASSISTANT_HEURE} max). Réessayez plus tard.`,
    };
  }
  return { autorise: true, raison: "" };
}

/**
 * Garde-fou de sortie : un modèle externe peut ignorer le prompt. On refuse
 * les brouillons vides, trop longs, porteurs d’un code d’accès ou d’une
 * promesse commerciale non tenue.
 */
export function verifierBrouillon(texte: string): string[] {
  const alertes: string[] = [];
  const propre = texte.trim();
  if (!propre) {
    alertes.push("Le brouillon est vide.");
    return alertes;
  }
  const mots = compterMots(propre);
  if (mots > MOTS_BROUILLON_MAX) {
    alertes.push(
      `Le brouillon dépasse ${MOTS_BROUILLON_MAX} mots (${mots}).`,
    );
  }
  if (contientCodeSensible(propre)) {
    alertes.push("Le brouillon contient un code d’accès (PIN).");
  }
  if (/\b(garanti(?:e|s)?|rembours(?:é|ée|és|ées|ement))\b/i.test(propre)) {
    alertes.push(
      "Le brouillon contient une promesse commerciale (garantie, remboursement).",
    );
  }
  return alertes;
}

function empreinte(texte: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < texte.length; index += 1) {
    hash ^= texte.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

/**
 * Référence stable : ré-enregistrer un brouillon identique renvoie le message
 * existant au lieu de créer un doublon dans l’outbox.
 */
export function refBrouillon(input: {
  logementId: string;
  intention: IntentionAssistant;
  ton: TonAssistant;
  canal: string;
  voyageur: string;
  details: string;
  texte: string;
}): string {
  const signature = [
    input.logementId,
    input.intention,
    input.ton,
    input.canal,
    input.voyageur.trim(),
    input.details.trim(),
    input.texte.trim(),
  ].join("|");
  return `assist-${input.intention}-${empreinte(signature)}`;
}
