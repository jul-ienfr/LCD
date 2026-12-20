/**
 * Messages entrants des canaux (spec 009, US5 / T110-T120).
 *
 * Ce domaine ne connaît ni HTTP ni base : il traduit une notification Meta
 * WhatsApp Cloud en événements sûrs (message ou statut), normalise le numéro,
 * et décide si la fenêtre de service de 24 h est encore ouverte. Le webhook
 * vérifie la signature avant d'appeler ce module ; l'inbox ne reçoit ensuite
 * que des données déjà validées.
 */
import type { CanalFil, SensMessage } from "./fil-voyageur";

export interface MessageCanalStocke {
  id: string;
  tenantId: string;
  filId: string;
  canal: CanalFil;
  sens: SensMessage;
  externalId: string | null;
  expediteur: string | null;
  destinataire: string | null;
  contenu: string;
  mediaId: string | null;
  mediaType: string | null;
  mediaMime: string | null;
  statut: string;
  recuLe: Date;
  luAt: Date | null;
  createdAt: Date;
}

export type TypeMediaWhatsApp =
  | "image"
  | "audio"
  | "video"
  | "document"
  | "sticker";

export interface MediaWhatsApp {
  type: TypeMediaWhatsApp;
  /** Identifiant Meta du média (le téléchargement exige le jeton côté serveur). */
  id: string;
  mimeType: string | null;
  legende: string | null;
}

export interface MessageCanalEntrant {
  genre: "message";
  phoneNumberId: string;
  externalId: string;
  /** Numéro du voyageur au format E.164 (`+336…`). */
  telephone: string;
  nom: string | null;
  contenu: string;
  media: MediaWhatsApp | null;
  /** Horodatage fourni par Meta (secondes Unix). */
  recuLe: Date;
}

export type StatutWhatsApp = "envoye" | "livre" | "lu" | "echec";

export interface StatutCanal {
  genre: "statut";
  phoneNumberId: string;
  externalId: string;
  statut: StatutWhatsApp;
  destinataire: string | null;
  recuLe: Date;
}

export type EvenementWhatsApp = MessageCanalEntrant | StatutCanal;

/** Durée de la fenêtre de service WhatsApp (24 h après le dernier entrant). */
export const FENETRE_SERVICE_MS = 24 * 60 * 60 * 1000;

const TYPES_MEDIA: readonly TypeMediaWhatsApp[] = [
  "image",
  "audio",
  "video",
  "document",
  "sticker",
];

/**
 * Normalise un numéro WhatsApp : Meta envoie `33612345678` (chiffres seuls),
 * LCD stocke et affiche `+33612345678`. Refuse tout ce qui n'est pas un
 * numéro international plausible.
 */
export function normaliserNumeroCanal(valeur: unknown): string | null {
  if (typeof valeur !== "string") return null;
  const chiffres = valeur.replace(/[\s().-]/g, "").replace(/^\+/, "");
  if (!/^[1-9]\d{7,14}$/.test(chiffres)) return null;
  return `+${chiffres}`;
}

/** Vrai si la fenêtre de service de 24 h est encore ouverte. */
export function fenetreServiceOuverte(
  dernierEntrantLe: Date | null,
  maintenant: Date = new Date(),
): boolean {
  if (!dernierEntrantLe) return false;
  const ecart = maintenant.getTime() - dernierEntrantLe.getTime();
  return ecart >= 0 && ecart < FENETRE_SERVICE_MS;
}

/** Heures restantes avant fermeture de la fenêtre, 0 si déjà fermée. */
export function heuresFenetreRestantes(
  dernierEntrantLe: Date | null,
  maintenant: Date = new Date(),
): number {
  if (!fenetreServiceOuverte(dernierEntrantLe, maintenant)) return 0;
  const restant =
    FENETRE_SERVICE_MS - (maintenant.getTime() - dernierEntrantLe!.getTime());
  return Math.max(0, Math.ceil(restant / (60 * 60 * 1000)));
}

/** Vrai si un envoi de texte libre est permis sur ce canal à cet instant. */
export function texteLibreAutorise(
  canal: string,
  dernierEntrantLe: Date | null,
  maintenant: Date = new Date(),
): boolean {
  if (canal !== "whatsapp") return true;
  return fenetreServiceOuverte(dernierEntrantLe, maintenant);
}

function horodatageMeta(valeur: unknown): Date | null {
  const secondes =
    typeof valeur === "number"
      ? valeur
      : typeof valeur === "string" && valeur.trim() !== ""
        ? Number(valeur)
        : Number.NaN;
  if (!Number.isFinite(secondes) || secondes <= 0) return null;
  const date = new Date(secondes * 1000);
  return Number.isNaN(date.getTime()) ? null : date;
}

function texteMedia(
  type: TypeMediaWhatsApp,
  legende: string | null,
): string {
  return legende?.trim() ? `[${type}] ${legende.trim()}` : `[${type}]`;
}

function lireMedia(
  type: string,
  valeur: Record<string, unknown>,
): MediaWhatsApp | null {
  if (!TYPES_MEDIA.includes(type as TypeMediaWhatsApp)) return null;
  const id = typeof valeur.id === "string" ? valeur.id.trim() : "";
  if (!id) return null;
  return {
    type: type as TypeMediaWhatsApp,
    id,
    mimeType: typeof valeur.mime_type === "string" ? valeur.mime_type : null,
    legende: typeof valeur.caption === "string" ? valeur.caption : null,
  };
}

const STATUTS_META: Record<string, StatutWhatsApp> = {
  sent: "envoye",
  delivered: "livre",
  read: "lu",
  failed: "echec",
};

/**
 * Extrait les événements utiles d'une notification WhatsApp Cloud. Tout ce qui
 * n'est pas reconnu est ignoré : le webhook répond 200 sans jamais inventer de
 * message. Plusieurs entrées et changements sont acceptés (Meta peut grouper).
 */
export function lireNotificationsWhatsApp(
  payload: unknown,
): EvenementWhatsApp[] {
  if (!payload || typeof payload !== "object") return [];
  const object = (payload as { object?: unknown }).object;
  if (object !== "whatsapp_business_account") return [];
  const entries = (payload as { entry?: unknown }).entry;
  if (!Array.isArray(entries)) return [];

  const evenements: EvenementWhatsApp[] = [];
  for (const entry of entries) {
    const changes = (entry as { changes?: unknown })?.changes;
    if (!Array.isArray(changes)) continue;
    for (const change of changes) {
      const value = (change as { value?: Record<string, unknown> })?.value;
      if (!value || typeof value !== "object") continue;
      const metadata = value.metadata as
        | { phone_number_id?: unknown }
        | undefined;
      const phoneNumberId =
        typeof metadata?.phone_number_id === "string"
          ? metadata.phone_number_id.trim()
          : "";
      if (!phoneNumberId) continue;

      const contacts = Array.isArray(value.contacts) ? value.contacts : [];
      const noms = new Map<string, string>();
      for (const contact of contacts) {
        const row = contact as {
          wa_id?: unknown;
          profile?: { name?: unknown };
        };
        const numero = normaliserNumeroCanal(row.wa_id);
        const nom =
          typeof row.profile?.name === "string"
            ? row.profile.name.trim()
            : "";
        if (numero && nom) noms.set(numero, nom);
      }

      const messages = Array.isArray(value.messages) ? value.messages : [];
      for (const message of messages) {
        const row = message as Record<string, unknown>;
        const externalId =
          typeof row.id === "string" ? row.id.trim() : "";
        const telephone = normaliserNumeroCanal(row.from);
        const recuLe = horodatageMeta(row.timestamp);
        if (!externalId || !telephone || !recuLe) continue;

        const type = typeof row.type === "string" ? row.type : "";
        let contenu = "";
        let media: MediaWhatsApp | null = null;
        if (type === "text") {
          const corps = (row.text as { body?: unknown } | undefined)?.body;
          contenu = typeof corps === "string" ? corps.trim() : "";
        } else {
          const brut = row[type];
          media =
            brut && typeof brut === "object"
              ? lireMedia(type, brut as Record<string, unknown>)
              : null;
          if (media) {
            contenu = texteMedia(media.type, media.legende);
          } else if (type === "button" || type === "interactive") {
            const reponse =
              (row.button as { text?: unknown } | undefined)?.text ??
              (row.interactive as { button_reply?: { title?: unknown } } | undefined)
                ?.button_reply?.title;
            contenu = typeof reponse === "string" ? reponse.trim() : "";
          }
        }
        if (!contenu) continue;

        evenements.push({
          genre: "message",
          phoneNumberId,
          externalId,
          telephone,
          nom: noms.get(telephone) ?? null,
          contenu,
          media,
          recuLe,
        });
      }

      const statuses = Array.isArray(value.statuses) ? value.statuses : [];
      for (const statut of statuses) {
        const row = statut as Record<string, unknown>;
        const externalId =
          typeof row.id === "string" ? row.id.trim() : "";
        const recuLe = horodatageMeta(row.timestamp);
        const traduit =
          typeof row.status === "string" ? STATUTS_META[row.status] : undefined;
        if (!externalId || !recuLe || !traduit) continue;
        evenements.push({
          genre: "statut",
          phoneNumberId,
          externalId,
          statut: traduit,
          destinataire: normaliserNumeroCanal(row.recipient_id),
          recuLe,
        });
      }
    }
  }
  return evenements;
}

/** Statut interne d'un message sortant à partir du statut Meta. */
export function statutMessageDepuisMeta(statut: StatutWhatsApp): string {
  if (statut === "echec") return "echec";
  if (statut === "lu") return "lu";
  if (statut === "livre") return "livre";
  return "envoye";
}
