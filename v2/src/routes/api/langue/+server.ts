import { redirect } from "@sveltejs/kit";
import { eq } from "drizzle-orm";
import { normaliserCode } from "@/domain/langue";
import { withTenant } from "@/infrastructure/db/client";
import { users } from "@/infrastructure/db/schema";
import { logErreur } from "@/lib/logger";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ url, cookies, locals }) => {
  const langue = normaliserCode(url.searchParams.get("lang")) ?? "fr";
  cookies.set("lcd_langue", langue, {
    path: "/",
    sameSite: "lax",
    maxAge: 365 * 24 * 60 * 60,
    secure: url.protocol === "https:",
  });

  // Préférence persistée : les e-mails propriétaire partent dans la langue
  // choisie ici, même si le cookie a expiré ou si l'envoi vient d'un cron.
  const session = locals.session;
  if (session?.user.id && session.user.tenantId) {
    try {
      await withTenant(session.user.tenantId, (tx) =>
        tx
          .update(users)
          .set({ langue, updatedAt: new Date() })
          .where(eq(users.id, session.user.id)),
      );
    } catch (erreur) {
      logErreur("langue.persistance", erreur, {
        utilisateur: session.user.id,
      });
    }
  }

  const retour = url.searchParams.get("retour") ?? "/hote";
  redirect(303, retour.startsWith("/") && !retour.startsWith("//") ? retour : "/hote");
};
