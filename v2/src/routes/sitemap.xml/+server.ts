import { LANGUES_PUBLIQUES } from "@/domain/page-publique";
import { alternates } from "@/lib/i18n/alternates";
import type { RequestHandler } from "./$types";

/**
 * Sitemap des pages publiques (spec 010, T074) : une URL par page et par
 * langue servie, avec les alternates `hreflang` correspondants.
 */
const PAGES = ["", "/aide", "/reserver", "/tarifs", "/legales", "/retour"];

export const GET: RequestHandler = ({ url }) => {
  const urls = PAGES.map((chemin) => {
    const adresse = `${url.origin}${chemin || "/"}`;
    const liens = alternates(adresse, LANGUES_PUBLIQUES).liens
      .map(
        (lien) =>
          `    <xhtml:link rel="alternate" hreflang="${lien.hreflang}" href="${lien.href}"/>`,
      )
      .join("\n");
    return [
      `  <url><loc>${adresse}</loc>`,
      liens,
      "  </url>",
    ].join("\n");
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
