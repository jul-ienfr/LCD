import { error } from "@sveltejs/kit";
import { DrizzlePagesSiteRepository } from "@/infrastructure/db/repositories/pages-site-repository";
import {
  chargerSitePublic,
  langueSite,
  titrePage,
} from "@/lib/server/site-public";
import { catalogueInvite } from "@/lib/i18n/catalogues/invite";
import { langueRequetePublique } from "@/lib/server/langue";
import type { PageServerLoad } from "./$types";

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
  const t = catalogueInvite(langue).sitePages;
  const depot = new DrizzlePagesSiteRepository();
  const page = await depot.trouverParSlug(tenant.id, event.params.article);
  if (!page || page.statut !== "publie" || page.type !== "blog") {
    error(404, t.articleIntrouvable);
  }
  const blocs = await depot.listerBlocs(tenant.id, page.id);
  return {
    tenant: { nom: tenant.nom, slug: tenant.slug },
    langue,
    t,
    page: {
      slug: page.slug,
      titre: titrePage(page, langue),
      description: page.seo.description,
      publieAt: page.publieAt,
    },
    blocs: blocs.filter((bloc) => bloc.visible),
  };
};
