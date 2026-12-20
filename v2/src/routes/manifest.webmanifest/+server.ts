import type { RequestHandler } from "./$types";
import { dirDe } from "@/domain/langue";
import { themeResolu } from "@/lib/apparence";
import { catalogueInvite } from "@/lib/i18n/catalogues/invite";
import { lireApparencePubliee } from "@/lib/server/apparence";
import { langueRequetePublique } from "@/lib/server/langue";

export const GET: RequestHandler = async (event) => {
  const langue = langueRequetePublique(event);
  const invite = catalogueInvite(langue);
  const apparence = await lireApparencePubliee();
  const theme = themeResolu(apparence);
  const identite = apparence.identite;

  const manifest = {
    id: "/",
    name: `${identite.nom} — conciergerie`,
    short_name: identite.nom.slice(0, 12) || "LCD Parc",
    description:
      "Conciergerie locative saisonnière : hôte, voyageur, propriétaire, prestataire.",
    lang: langue,
    dir: dirDe(langue),
    start_url: "/",
    scope: "/",
    display: "standalone",
    display_override: ["window-controls-overlay", "standalone", "minimal-ui"],
    orientation: "portrait",
    background_color: theme.clair.fond,
    theme_color: theme.clair.accent,
    categories: ["travel", "business", "productivity"],
    prefer_related_applications: false,
    icons: [
      ...(identite.logoUrl
        ? [{ src: identite.logoUrl, sizes: "any", type: "image/svg+xml" }]
        : []),
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/icons/maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: invite.aide.piedReserver,
        short_name: invite.vitrine.piedReserver,
        url: "/reserver",
      },
      {
        name: invite.voyageur.espaceVoyageur,
        short_name: invite.voyageur.espaceVoyageur,
        url: "/voyageur",
      },
      {
        name: invite.vitrine.piedEspaceHote,
        short_name: invite.vitrine.piedEspaceHote,
        url: "/hote",
      },
    ],
  };

  return new Response(JSON.stringify(manifest), {
    headers: {
      "content-type": "application/manifest+json; charset=utf-8",
      "cache-control": "public, max-age=300",
      vary: "Cookie, Accept-Language",
    },
  });
};
