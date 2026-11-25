/**
 * Journal d'audit générique (spec 006).
 *
 * Écrit une entrée `audit_logs` pour l'action d'un acteur authentifié, dans le
 * tenant de sa session. Point unique pour les écrans d'administration qui
 * n'ont pas de cas d'usage métier dédié (seuils d'alerte, réglages
 * plateforme…).
 */

import type { RequestEvent } from "@sveltejs/kit";
import { withTenant } from "@/infrastructure/db/client";
import { auditLogs } from "@/infrastructure/db/schema";
import { tenantIdDeSession } from "@/lib/server/session";

export interface EntreeAudit {
  action: string;
  cible?: string | null;
  ref?: string | null;
  payload?: Record<string, unknown>;
}

export async function logAudit(
  event: RequestEvent,
  entree: EntreeAudit,
): Promise<void> {
  const session = event.locals.session;
  if (!session?.user) return;
  const tenantId = tenantIdDeSession(session);
  await withTenant(tenantId, (tx) =>
    tx.insert(auditLogs).values({
      tenantId,
      qui: session.user.email,
      action: entree.action,
      cible: entree.cible ?? null,
      ref: entree.ref ?? null,
      payload: entree.payload ?? {},
    }),
  );
}
