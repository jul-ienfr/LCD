import { fail, isRedirect, redirect } from "@sveltejs/kit";
import { APIError } from "better-auth/api";
import { auth } from "@/lib/server/auth";
import { logErreur } from "@/lib/logger";
import { traductionsCompte } from "@/lib/i18n-staff";
import { langueRequete } from "@/lib/server/langue";
import type { Actions, PageServerLoad } from "./$types";

export const load: PageServerLoad = (event) => ({
  token: event.url.searchParams.get("token") ?? "",
  t: traductionsCompte(langueRequete(event)),
});

export const actions = {
  default: async (event) => {
    const t = traductionsCompte(langueRequete(event));
    const donnees = await event.request.formData();
    const token = String(donnees.get("token") ?? "");
    const motDePasse = String(donnees.get("password") ?? "");
    const confirmation = String(donnees.get("confirmation") ?? "");

    if (!token) return fail(400, { ok: false, message: t.messageLienInvalide });
    if (motDePasse.length < 12) {
      return fail(400, {
        ok: false,
        message: t.messageMotDePasseCourt,
      });
    }
    if (motDePasse !== confirmation) {
      return fail(400, { ok: false, message: t.messageConfirmationDifferente });
    }

    try {
      await auth.api.resetPassword({
        body: { newPassword: motDePasse, token },
        headers: event.request.headers,
      });
    } catch (error) {
      if (isRedirect(error)) throw error;
      if (error instanceof APIError) {
        return fail(400, {
          ok: false,
          message: t.messageLienExpire,
        });
      }
      logErreur("reinitialiserMotDePasse", error);
      return fail(500, {
        ok: false,
        message: t.messageReinitialisationImpossible,
      });
    }

    redirect(303, "/login?reinitialise=1");
  },
} satisfies Actions;
