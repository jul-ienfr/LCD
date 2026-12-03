/**
 * POST /api/ha/evenements — webhook entrant signé d'une box (spec 007 FR-014,
 * spec 008 T026).
 *
 * Enregistre ce que LCD n'a pas initié. Aujourd'hui deux familles :
 *
 *   - `porte.ouverture` : une ouverture faite côté Home Assistant ;
 *   - `etat.*` : le dernier état d'une cible, poussé par la box. Ce n'est
 *     jamais une vérité — c'est ce que la box a vu, et quand. L'écran en
 *     affiche l'âge, et aucune décision d'accès ne le lit.
 *
 * La signature est vérifiée AVANT toute lecture en base, en temps constant.
 * Aucun jeton n'est journalisé, même en cas d'échec.
 *
 * Format symétrique de l'émetteur V2 (`webhook-http.ts`) :
 *   X-LCD-Signature: sha256=<hex>
 *   X-LCD-Timestamp: <epoch secondes>
 */

import { json } from "@sveltejs/kit";
import { createHmac, timingSafeEqual } from "node:crypto";
import { sql, withTenant } from "@/infrastructure/db/client";
import { auditLogs } from "@/infrastructure/db/schema";
import { DrizzleEtatsHaRepository } from "@/infrastructure/db/repositories/etats-ha-repository";
import { DrizzlePortesRepository } from "@/infrastructure/db/repositories/portes-repository";
import { logErreur } from "@/lib/logger";
import type { RequestHandler } from "./$types";

/** Fenêtre anti-rejeu : au-delà, la signature est refusée. */
const FENETRE_SECONDES = 300;

function signatureValide(
  secret: string,
  corps: string,
  entete: string,
): boolean {
  const attendu = `sha256=${createHmac("sha256", secret).update(corps).digest("hex")}`;
  const a = Buffer.from(attendu);
  const b = Buffer.from(entete);
  return a.length === b.length && timingSafeEqual(a, b);
}

export const POST: RequestHandler = async ({ request }) => {
  const secret = process.env.HA_WEBHOOK_SECRET ?? "";
  if (!secret) {
    return json({ ok: false, erreur: "webhook_non_configure" }, { status: 503 });
  }

  const corps = await request.text();
  const signature = request.headers.get("x-lcd-signature") ?? "";
  const horodatage = Number(request.headers.get("x-lcd-timestamp") ?? "0");

  // 1. Signature d'abord : rien n'est lu en base avant ce contrôle.
  if (!signature || !signatureValide(secret, corps, signature)) {
    return json({ ok: false }, { status: 401 });
  }

  // 2. Anti-rejeu.
  const maintenant = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(horodatage) || Math.abs(maintenant - horodatage) > FENETRE_SECONDES) {
    return json({ ok: false, erreur: "signature_expiree" }, { status: 401 });
  }

  let evenement: Record<string, unknown>;
  try {
    evenement = JSON.parse(corps) as Record<string, unknown>;
  } catch {
    return json({ ok: false, erreur: "corps_invalide" }, { status: 400 });
  }

  const siteCode = typeof evenement.site === "string" ? evenement.site : "";
  const type = typeof evenement.type === "string" ? evenement.type : "";

  // Les états ont leur propre route logique : pas de porte, pas d'issue.
  // On les traite avant la validation de porte, sinon un état légitime serait
  // refusé faute de `porte`.
  if (type.startsWith("etat.")) {
    return traiterEtat({ evenement, siteCode });
  }

  const porteCode = typeof evenement.porte === "string" ? evenement.porte : "";
  const logementCode =
    typeof evenement.logement === "string" ? evenement.logement : null;
  const outcome =
    typeof evenement.outcome === "string" ? evenement.outcome : "performed";
  const reason = typeof evenement.reason === "string" ? evenement.reason : "";

  if (!siteCode || !porteCode) {
    return json({ ok: false, erreur: "corps_invalide" }, { status: 400 });
  }

  try {
    // Le site donne le tenant ; la porte doit exister sur ce site.
    const portes = new DrizzlePortesRepository();
    const site = await trouverSiteParCode(siteCode);
    if (!site) return json({ ok: false }, { status: 404 });

    const porte = (await portes.listerPortes(site.tenantId)).find(
      (p) => p.siteId === site.id && p.code === porteCode,
    );
    if (!porte) {
      return json({ ok: false, erreur: "porte_inconnue" }, { status: 404 });
    }

    await withTenant(site.tenantId, (tx) =>
      tx.insert(auditLogs).values({
        tenantId: site.tenantId,
        qui: "ha",
        action: "porte.ouverture",
        cible: porteCode,
        ref: logementCode,
        payload: { outcome, reason, source: "box", site: siteCode },
      }),
    );

    return json({ ok: true }, { status: 202 });
  } catch (erreur) {
    logErreur("portes.webhook", erreur, { siteCode, porteCode });
    return json({ ok: false }, { status: 500 });
  }
};

/**
 * Le site donne le tenant. La box ne connaît que le code de son site :
 * `tenant_du_site` est le seul point qui traverse la RLS, et il ne retourne
 * que l'identifiant et le tenant.
 */
async function trouverSiteParCode(code: string) {
  const lignes = await sql<{ site_id: string; tenant_id: string }[]>`
    SELECT * FROM tenant_du_site(${code})
  `;
  const ligne = lignes[0];
  if (!ligne) return null;
  return { id: ligne.site_id, tenantId: ligne.tenant_id };
}

/**
 * `etat.*` — la box pousse le dernier état d'une cible.
 *
 * Trois contrôles, dans cet ordre :
 *
 * 1. La cible doit être un NOM LOGIQUE (`clim_salon`). Un `entity_id`
 *    (`climate.salon`) est refusé : il ne doit jamais entrer dans le modèle
 *    (SC-004). C'est ce qui empêche une box compromise de remplir LCD de
 *    noms d'entités.
 * 2. Le logement doit exister sur le site de la box : le code du logement
 *    identifie le logement, pas un identifiant devinable.
 * 3. `constate` doit être un instant ISO. À défaut, on prend l'heure de
 *    réception — mieux vaut un âge approximatif qu'un état éternellement frais.
 */
const NOM_CIBLE = /^[a-z0-9_]{1,64}$/;

async function traiterEtat(input: {
  evenement: Record<string, unknown>;
  siteCode: string;
}): Promise<Response> {
  const { evenement, siteCode } = input;
  const cible = typeof evenement.cible === "string" ? evenement.cible.trim() : "";
  const capacite =
    typeof evenement.capacite === "string" ? evenement.capacite.trim() : "";
  const logementCode =
    typeof evenement.logement === "string" ? evenement.logement.trim() : "";

  if (!siteCode || !logementCode || !NOM_CIBLE.test(cible) || !capacite) {
    return json({ ok: false, erreur: "corps_invalide" }, { status: 400 });
  }

  const constateBrut =
    typeof evenement.constate === "string" ? evenement.constate : "";
  const constate = constateBrut && !Number.isNaN(Date.parse(constateBrut))
    ? new Date(constateBrut)
    : new Date();

  try {
    const site = await trouverSiteParCode(siteCode);
    if (!site) return json({ ok: false }, { status: 404 });

    // Le logement est identifié par son code DANS ce tenant. Un code qui
    // n'existe pas ne crée rien : l'état serait orphelin.
    const lignes = await sql<{ id: string }[]>`
      SELECT id FROM logements
      WHERE tenant_id = ${site.tenantId} AND code = ${logementCode}
      LIMIT 1
    `;
    const logement = lignes[0];
    if (!logement) {
      return json({ ok: false, erreur: "logement_inconnu" }, { status: 404 });
    }

    const { ecrit } = await new DrizzleEtatsHaRepository().upsert({
      tenantId: site.tenantId,
      logementId: logement.id,
      cible,
      capacite,
      valeur: evenement.valeur ?? null,
      constateLe: constate.toISOString(),
      source: "webhook",
    });

    // `ecrit: false` n'est pas une erreur : la poussée était plus ancienne que
    // ce qu'on avait déjà. On répond quand même 202 pour que la box n'insiste
    // pas — réessayer ne changerait rien.
    return json({ ok: true, ecrit }, { status: 202 });
  } catch (erreur) {
    logErreur("ha.evenements.etat", erreur, { siteCode, logementCode, cible });
    return json({ ok: false }, { status: 500 });
  }
}
