import { fail, isRedirect, redirect } from "@sveltejs/kit";
import { APIError } from "better-auth/api";
import { auth } from "@/lib/server/auth";
import { logErreur } from "@/lib/logger";
import { traductionsCompte } from "@/lib/i18n-staff";
import { langueRequete } from "@/lib/server/langue";
import type { Actions, PageServerLoad } from "./$types";

export const load: PageServerLoad = (event) => {
  if (event.locals.session?.user.twoFactorEnabled === false) redirect(303, "/login");
  return { t: traductionsCompte(langueRequete(event)) };
};

export const actions = {
  default: async (event) => {
    const t = traductionsCompte(langueRequete(event));
    const donnees = await event.request.formData();
    const code = String(donnees.get("code") ?? "").replace(/\s/gu, "");
    if (!/^\d{6}$/u.test(code)) {
      return fail(400, { message: t.messageCodeFormat });
    }
    try {
      await auth.api.verifyTOTP({
        body: { code },
        headers: event.request.headers,
      });
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (error instanceof APIError) {
        return fail(400, {
          message:
            error.status === "TOO_MANY_REQUESTS"
              ? t.messageTropDeTentatives
              : t.messageCodeRefuse,
        });
      }
      logErreur("twofactor.verify", error);
      return fail(500, { message: t.messageVerificationImpossible });
    }
    redirect(303, "/hote");
  },
} satisfies Actions;
