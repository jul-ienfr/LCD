import { isRedirect, redirect } from "@sveltejs/kit";
import { echecSaisie } from "@/lib/server/saisie";
import { ROLES_APERCU, roleApercuValide } from "@/domain/apercu";
import { libelleRole } from "@/domain/utilisateur";
import { withTenant } from "@/infrastructure/db/client";
import { auditLogs } from "@/infrastructure/db/schema";
import { lireApercu, poserCookieApercu } from "@/lib/server/apercu";
import { requireSuperAdmin, tenantIdDeSession } from "@/lib/server/session";
import type { Actions, PageServerLoad } from "./$types";
import { formaterDateHeure } from "@/lib/i18n/formater";
import { langueRequete } from "@/lib/server/langue";
import { traductionsNavigation } from "@/lib/i18n-nav";
import { traductionsVoirComme } from "@/lib/i18n-staff";

export const load: PageServerLoad = async (event) => {
  const langue = langueRequete(event);
  const session = requireSuperAdmin(event);
  const apercu = lireApercu(event, session);

  return {
    tNav: traductionsNavigation(langue),
    t: traductionsVoirComme(langue),
    apercu: apercu
      ? {
          role: apercu.role,
          libelle: libelleRole(apercu.role),
          email: apercu.email,
          expire: formaterDateHeure(new Date(apercu.exp * 1000), langue, "short"),
        }
      : null,
    roles: ROLES_APERCU.map((role) => ({ id: role, libelle: libelleRole(role) })),
    erreur: event.url.searchParams.get("erreur"),
  };
};

export const actions = {
  demarrer: async (event) => {
    const session = requireSuperAdmin(event);
    const tenantId = tenantIdDeSession(session);
    const donnees = await event.request.formData();
    const role = String(donnees.get("role") ?? "");
    const email = session.user.email;

    if (!roleApercuValide(role)) {
      return echecSaisie(donnees, "role");
    }
    if (!email) {
      return echecSaisie(donnees, "email");
    }

    poserCookieApercu(event, email, role);
    await withTenant(tenantId, (tx) =>
      tx.insert(auditLogs).values({
        tenantId,
        qui: email,
        action: "apercu.demarrer",
        cible: role,
        ref: `apercu-${crypto.randomUUID()}`,
        payload: { role, email_reel: email },
      }),
    );

    redirect(303, "/hote");
  },
} satisfies Actions;
