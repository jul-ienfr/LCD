import { catalogueInvite } from "@/lib/i18n/catalogues/invite";
import { langueRequetePublique } from "@/lib/server/langue";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = (event) => {
  const langue = langueRequetePublique(event);
  return { t: catalogueInvite(langue).developpeurs };
};
