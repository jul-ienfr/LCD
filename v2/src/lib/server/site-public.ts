import { error } from "@sveltejs/kit";
import { choisirLangue, type LanguePublique, type PageSite } from "@/domain/page-publique";
import { DrizzlePagesSiteRepository } from "@/infrastructure/db/repositories/pages-site-repository";
import { DrizzleSitesTenantsRepository } from "@/infrastructure/db/repositories/sites-tenants-repository";
import { DrizzleTenantRepository } from "@/infrastructure/db/repositories/tenant-repository";
import { moduleFermePour } from "@/lib/server/modules-tenant";
import { traductionsSite } from "@/lib/i18n-site";

/**
 * Résolution commune des pages publiques spéciales (blog, FAQ, villes).
 * Mêmes refus que `/site/[slug]` : tenant inconnu, module fermé ou site non
 * publié répondent 404 sans révéler l'existence de l'espace.
 */
export async function chargerSitePublic(
  slug: string,
  langue: LanguePublique,
) {
  const t = traductionsSite(langue);
  const tenant = await new DrizzleTenantRepository().trouverParSlug(slug);
  if (!tenant) error(404, t.introuvable);
  if (await moduleFermePour(tenant.id, "site_paiement")) {
    error(404, t.introuvable);
  }
  const site = await new DrizzleSitesTenantsRepository().trouverParTenant(
    tenant.id,
  );
  if (!site || site.statut !== "publie") error(404, t.nonPublie);
  return { tenant, site };
}

export async function pagesPubliees(
  tenantId: string,
  siteId: string,
  type?: PageSite["type"],
): Promise<PageSite[]> {
  const pages = await new DrizzlePagesSiteRepository().listerParSite(
    tenantId,
    siteId,
  );
  return pages.filter(
    (page) =>
      page.statut === "publie" && (type === undefined || page.type === type),
  );
}

export function langueSite(
  demandee: string | null,
  langueCookie: string | undefined,
  langues: readonly LanguePublique[],
): LanguePublique {
  return choisirLangue(demandee ?? langueCookie ?? "fr", langues);
}

export function titrePage(page: PageSite, langue: LanguePublique): string {
  return page.seo.title || page.langues[langue] || page.slug;
}
