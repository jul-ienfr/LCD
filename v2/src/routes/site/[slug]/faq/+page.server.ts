import { DrizzlePagesSiteRepository } from "@/infrastructure/db/repositories/pages-site-repository";
import { chargerSitePublic, langueSite, pagesPubliees } from "@/lib/server/site-public";
import { catalogueInvite } from "@/lib/i18n/catalogues/invite";
import { langueRequetePublique } from "@/lib/server/langue";
import type { PageServerLoad } from "./$types";

interface QuestionFaq {
  question: string;
  reponse: string;
}

export const load: PageServerLoad = async (event) => {
  const { tenant, site } = await chargerSitePublic(
    event.params.slug,
    langueRequetePublique(event),
  );
  const langue = langueSite(
    event.url.searchParams.get("lang"),
    event.cookies.get("lcd_langue"),
    site.langues,
  );
  const depot = new DrizzlePagesSiteRepository();
  const pages = await pagesPubliees(tenant.id, site.id, "faq");
  const questions: QuestionFaq[] = [];
  for (const page of pages) {
    const blocs = await depot.listerBlocs(tenant.id, page.id);
    for (const bloc of blocs) {
      if (!bloc.visible || bloc.type !== "faq") continue;
      const items = Array.isArray(bloc.contenu.items) ? bloc.contenu.items : [];
      for (const item of items) {
        if (
          typeof item === "object" &&
          item !== null &&
          typeof (item as { question?: unknown }).question === "string" &&
          typeof (item as { reponse?: unknown }).reponse === "string"
        ) {
          questions.push({
            question: (item as QuestionFaq).question,
            reponse: (item as QuestionFaq).reponse,
          });
        }
      }
    }
  }
  return {
    tenant: { nom: tenant.nom, slug: tenant.slug },
    questions,
    langue,
    t: catalogueInvite(langue).sitePages,
  };
};
