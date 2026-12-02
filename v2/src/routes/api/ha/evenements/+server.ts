/**
 * POST /api/ha/evenements — webhook entrant signé d'une box (spec 007, FR-014).
 *
 * Enregistre ce que LCD n'a pas initié : une ouverture faite côté Home
 * Assistant. La signature est vérifiée AVANT toute lecture en base, en temps
 * constant. Aucun jeton n'est journalisé, même en cas d'échec.
 *
 * Format symétrique de l'émetteur V2 (`webhook-http.ts`) :
 *   X-LCD-Signature: sha256=<hex>
 *   X-LCD-Timestamp: <epoch secondes>
 */

import { json } from "@sveltejs/kit";
import { createHmac, timingSafeEqual } from "node:crypto";
import { sql, withTenant } from "@/infrastructure/db/client";
import { auditLogs } from "@/infrastructure/db/schema";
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
