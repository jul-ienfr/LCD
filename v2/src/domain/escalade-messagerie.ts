/**
 * Spec 006, FR-050 — Escalade messagerie.
 *
 * Règles:
 * - Délai de première réponse: un fil avec un message entrant non répondu
 *   depuis plus de N minutes déclenche une alerte.
 * - Mot-clé d'urgence: un message entrant contenant un mot-clé déclenche
 *   une alerte immédiate.
 *
 * Ce module est pur (pas d'I/O) : il classe les fils et messages candidats.
 */

export interface FilCandidatEscalade {
  id: string;
  tenantId: string;
  logementNom: string | null;
  voyageurNom: string | null;
  sujet: string | null;
  dernierMessageAt: Date | null;
  createdAt: Date;
}

export interface MessageCandidatUrgence {
  id: string;
  filId: string;
  tenantId: string;
  contenu: string;
  createdAt: Date;
}

export type SeveriteEscaladeMessagerie = "avertissement" | "critique";

export interface AlerteEscalade {
  cle: string;
  source: "escalade_messagerie";
  severite: SeveriteEscaladeMessagerie;
  message: string;
  details: Record<string, unknown>;
  runbook: string;
}

export interface ReglesEscaladeMessagerie {
  /** Délai avant alerte de première réponse, en minutes. 0 = désactivé. */
  delaiPremiereReponseMinutes: number;
  /** Mots-clés d'urgence (comparaison insensible à la casse/accents). */
  motsClesUrgence: readonly string[];
}

export const REGLES_ESCALADE_DEFAUT: ReglesEscaladeMessagerie = {
  delaiPremiereReponseMinutes: 60,
  motsClesUrgence: ["urgent", "urgence", "inondation", "fuite", "incendie", "gaz", "panne", "bloque", "bloqué"],
};

export function normaliserTexteEscalade(texte: string): string {
  return texte
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function detecterMotCleUrgence(
  contenu: string,
  motsCles: readonly string[],
): string | null {
  if (motsCles.length === 0) return null;
  const normalise = normaliserTexteEscalade(contenu);
  for (const mot of motsCles) {
    const m = normaliserTexteEscalade(mot);
    if (!m) continue;
    // Correspondance sur frontière de mot : pas de lettre/chiffre adjacent.
    const pattern = new RegExp(
      `(?<![\\p{L}\\p{N}])${echapperRegex(m)}(?![\\p{L}\\p{N}])`,
      "u",
    );
    if (pattern.test(normalise)) return mot;
  }
  return null;
}

function echapperRegex(texte: string): string {
  return texte.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function alertePremiereReponse(
  fil: FilCandidatEscalade,
  regles: ReglesEscaladeMessagerie,
  maintenant: Date,
): AlerteEscalade | null {
  const delai = regles.delaiPremiereReponseMinutes;
  if (delai <= 0) return null;
  const reference = fil.dernierMessageAt ?? fil.createdAt;
  const ageMinutes = (maintenant.getTime() - reference.getTime()) / 60_000;
  if (ageMinutes < delai) return null;
  const cible = fil.voyageurNom ?? fil.sujet ?? fil.id;
  const logement = fil.logementNom ? ` (${fil.logementNom})` : "";
  return {
    cle: `escalade:reponse:${fil.tenantId}:${fil.id}`,
    source: "escalade_messagerie",
    severite: ageMinutes >= delai * 2 ? "critique" : "avertissement",
    message: `Première réponse en attente depuis ${Math.round(ageMinutes)} min pour ${cible}${logement}.`,
    details: {
      type: "premiere_reponse",
      filId: fil.id,
      tenantId: fil.tenantId,
      ageMinutes: Math.round(ageMinutes),
      seuilMinutes: delai,
      logementNom: fil.logementNom,
      voyageurNom: fil.voyageurNom,
    },
    runbook: "runbook-production.md §escalade-messagerie",
  };
}

export function alerteMotCleUrgence(
  message: MessageCandidatUrgence,
  regles: ReglesEscaladeMessagerie,
): AlerteEscalade | null {
  const mot = detecterMotCleUrgence(message.contenu, regles.motsClesUrgence);
  if (!mot) return null;
  return {
    cle: `escalade:urgence:${message.tenantId}:${message.filId}:${message.id}`,
    source: "escalade_messagerie",
    severite: "critique",
    message: `Mot-clé d'urgence "${mot}" détecté dans un message entrant.`,
    details: {
      type: "mot_cle_urgence",
      filId: message.filId,
      messageId: message.id,
      tenantId: message.tenantId,
      motCle: mot,
    },
    runbook: "runbook-production.md §escalade-messagerie",
  };
}