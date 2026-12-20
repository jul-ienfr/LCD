import { error } from "@sveltejs/kit";
import { DrizzlePagesSiteRepository } from "@/infrastructure/db/repositories/pages-site-repository";
import { DrizzleSitesTenantsRepository } from "@/infrastructure/db/repositories/sites-tenants-repository";
import { DrizzleTenantRepository } from "@/infrastructure/db/repositories/tenant-repository";
import { traductionsSite } from "@/lib/i18n-site";
import { langueRequetePublique } from "@/lib/server/langue";
import { moduleFermePour } from "@/lib/server/modules-tenant";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async (event) => {
  const { params, url } = event;
  const t = traductionsSite(langueRequetePublique(event));
  const tenant = await new DrizzleTenantRepository().trouverParSlug(params.slug);
  if (!tenant) error(404, t.introuvable);
  // SC-011 : site fermé = sitemap fermé, pour ne pas faire indexer des pages
  // qui répondent 404.
  if (await moduleFermePour(tenant.id, "site_paiement")) {
    error(404, t.introuvable);
  }

  const site = await new DrizzleSitesTenantsRepository().trouverParTenant(
    tenant.id,
  );
  if (!site || site.statut !== "publie") error(404, t.nonPublie);

  const pages = (await new DrizzlePagesSiteRepository().listerParSite(
    tenant.id,
    site.id,
  )).filter((page) => page.statut === "publie");

  const urls = pages.map((page) => {
    const chemin = page.slug === "accueil" ? "" : `/${page.slug}`;
    const adresse = `${url.origin}/site/${tenant.slug}${chemin}`;
    const alternates = site.langues
      .map(
        (langue) =>
          `    <xhtml:link rel="alternate" hreflang="${langue}" href="${adresse}?lang=${langue}"/>`,
      )
      .join("\n");
    return `  <url><loc>${adresse}</loc>\n${alternates}\n  </url>`;
  });

  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join("\n")}\n</urlset>`,
    {
      headers: {
        "content-type": "application/xml; charset=utf-8",
        "cache-control": "public, max-age=300",
      },
    },
  );
};
