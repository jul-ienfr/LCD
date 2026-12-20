import { traductionsLectureSeule } from "@/lib/i18n-staff";
import { langueRequetePublique } from "@/lib/server/langue";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = (event) => ({
  t: traductionsLectureSeule(langueRequetePublique(event)),
});
