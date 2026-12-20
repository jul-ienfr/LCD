import { langueRequetePublique } from "@/lib/server/langue";
import { traductionsAide } from "@/lib/i18n/public/aide";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async (event) => ({
  t: traductionsAide(langueRequetePublique(event)),
});
