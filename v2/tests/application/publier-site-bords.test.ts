import { describe, expect, it } from "vitest";
import { PublierSite } from "@/application/use-cases/publier-site";
import type { PageSite, SeoPage, SiteTenant } from "@/domain/page-publique";
import type { PagesSiteRepository } from "@/application/ports/pages-site-repository";
import type { SitesTenantsRepository } from "@/application/ports/sites-tenants-repository";

/**
 * Publication de site — cas limites (couverture 100 %, FR-030) : échec de la
 * mise à jour du site et page non retrouvée à la publication.
 */

const SEO: SeoPage = {
  title: "Villa Océan — La Rochelle",
  description: "Une villa lumineuse face à l'océan, idéale pour six personnes.",
  ogImage: null,
};

function site(): SiteTenant {
  return {
    id: "site-1",
    tenantId: "tenant-1",
    template: "ocean",
    langues: ["fr"],
    seoDefaut: SEO,
    statut: "brouillon",
    publieAt: null,
  };
}

function page(overrides: Partial<PageSite> = {}): PageSite {
  return {
    id: "page-1",
    tenantId: "tenant-1",
    siteId: "site-1",
    slug: "accueil",
    type: "accueil",
    logementId: null,
    template: "ocean",
    statut: "brouillon",
    seo: SEO,
    langues: { fr: "Bienvenue" },
    publieAt: null,
    ...overrides,
  };
}

function sitesRepo(miseAJour: SitesTenantsRepository["mettreAJour"]): SitesTenantsRepository {
  return {
    trouverParTenant: async () => site(),
    creer: async () => {
      throw new Error("non utilisé");
    },
    mettreAJour: miseAJour,
  };
}

function pagesRepo(
  pages: PageSite[],
  mettreAJour: PagesSiteRepository["mettreAJour"],
): PagesSiteRepository {
  return {
    listerParSite: async () => pages,
    trouverParId: async (_tenantId, pageId) =>
      pages.find((entree) => entree.id === pageId) ?? null,
    trouverParSlug: async (_tenantId, slug) =>
      pages.find((entree) => entree.slug === slug) ?? null,
    creer: async () => {
      throw new Error("non utilisé");
    },
    mettreAJour,
    supprimer: async () => false,
    remplacerBlocs: async () => {},
    listerBlocs: async () => [],
  };
}

describe("PublierSite — cas limites", () => {
  it("refuse quand la mise à jour du site n'aboutit pas", async () => {
    const uc = new PublierSite(
      sitesRepo(async () => null),
      pagesRepo([page()], async () => null),
    );

    await expect(uc.executer("tenant-1")).rejects.toMatchObject({
      code: "SITE_INVALIDE",
    });
  });

  it("ignore une page qui n'a pas pu être publiée", async () => {
    const uc = new PublierSite(
      sitesRepo(async (_tenantId, data) => ({ ...site(), ...data })),
      pagesRepo([page()], async () => null),
    );

    const resultat = await uc.executer("tenant-1");

    expect(resultat.site.statut).toBe("publie");
    expect(resultat.pages).toEqual([]);
  });
});
