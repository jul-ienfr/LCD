import { fail } from "@sveltejs/kit";
import { APIError } from "better-auth/api";
import { auth } from "@/lib/server/auth";
import { env } from "@/lib/env";
import { logErreur } from "@/lib/logger";
import { traductionsCompte } from "@/lib/i18n-staff";
import { langueRequete } from "@/lib/server/langue";
import type { Actions, PageServerLoad } from "./$types";

export const load: PageServerLoad = (event) => ({
  t: traductionsCompte(langueRequete(event)),
});

export const actions = {
  default: async (event) => {
    const t = traductionsCompte(langueRequete(event));
    const donnees = await event.request.formData();
    const email = String(donnees.get("email") ?? "").trim().toLowerCase();
    if (!email) return fail(400, { message: t.messageEmailVide });

    try {
      await auth.api.requestPasswordReset({
        body: {
          email,
          redirectTo: `${env.APP_URL.replace(/\/$/, "")}/reinitialiser-mot-de-passe`,
        },
        headers: event.request.headers,
      });
    } catch (error) {
      if (!(error instanceof APIError)) {
        logErreur("motdepasseoublie", error);
      }
    }

    return {
      ok: true,
      message: t.messageEmailEnvoye,
    };
  },
} satisfies Actions;
