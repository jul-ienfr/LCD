import { chargerSitePublic, langueSite, pagesPubliees, titrePage } from "@/lib/server/site-public";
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
  const villes = (await pagesPubliees(tenant.id, site.id, "ville")).map(
    (page) => ({
      slug: page.slug,
      titre: titrePage(page, langue),
      resume: page.seo.description,
    }),
  );
  return {
    tenant: { nom: tenant.nom, slug: tenant.slug },
    villes,
    langue,
    t: catalogueInvite(langue).sitePages,
  };
};
