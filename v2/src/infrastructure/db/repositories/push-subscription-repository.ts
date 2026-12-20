import { and, eq } from "drizzle-orm";
import type {
  AbonnementPushStocke,
  EnregistrerAbonnementPushData,
  PushSubscriptionRepository,
} from "@/application/ports/push-subscription-repository";
import { withTenant } from "../client";
import { pushSubscriptions } from "../schema";

function versDomaine(
  row: typeof pushSubscriptions.$inferSelect,
): AbonnementPushStocke {
  return {
    id: row.id,
    tenantId: row.tenantId,
    userId: row.userId,
    endpoint: row.endpoint,
    p256dh: row.p256dh,
    auth: row.auth,
  };
}

export class DrizzlePushSubscriptionRepository
  implements PushSubscriptionRepository
{
  async enregistrer(data: EnregistrerAbonnementPushData): Promise<void> {
    await withTenant(data.tenantId, async (tx) => {
      await tx
        .insert(pushSubscriptions)
        .values({
          tenantId: data.tenantId,
          userId: data.userId,
          endpoint: data.endpoint,
          p256dh: data.p256dh,
          auth: data.auth,
          userAgent: data.userAgent ?? null,
        })
        .onConflictDoUpdate({
          target: pushSubscriptions.endpoint,
          set: {
            tenantId: data.tenantId,
            userId: data.userId,
            p256dh: data.p256dh,
            auth: data.auth,
            userAgent: data.userAgent ?? null,
            updatedAt: new Date(),
          },
        });
    });
  }

  async supprimer(
    tenantId: string,
    userId: string,
    endpoint: string,
  ): Promise<boolean> {
    return withTenant(tenantId, async (tx) => {
      const supprimes = await tx
        .delete(pushSubscriptions)
        .where(
          and(
            eq(pushSubscriptions.tenantId, tenantId),
            eq(pushSubscriptions.userId, userId),
            eq(pushSubscriptions.endpoint, endpoint),
          ),
        )
        .returning({ id: pushSubscriptions.id });
      return supprimes.length > 0;
    });
  }

  async listerParTenant(tenantId: string): Promise<AbonnementPushStocke[]> {
    return withTenant(tenantId, async (tx) => {
      const rows = await tx
        .select()
        .from(pushSubscriptions)
        .where(eq(pushSubscriptions.tenantId, tenantId));
      return rows.map(versDomaine);
    });
  }

  async supprimerParEndpoint(
    tenantId: string,
    endpoint: string,
  ): Promise<void> {
    await withTenant(tenantId, async (tx) => {
      await tx
        .delete(pushSubscriptions)
        .where(
          and(
            eq(pushSubscriptions.tenantId, tenantId),
            eq(pushSubscriptions.endpoint, endpoint),
          ),
        );
    });
  }
}
