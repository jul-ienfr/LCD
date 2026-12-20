import { dirDe } from "@/domain/langue";
import { DrizzleTenantRepository } from "@/infrastructure/db/repositories/tenant-repository";
import { formaterMessage as tf } from "@/lib/i18n/message";
import { traductionsWidget } from "@/lib/i18n-widget";
import { langueRequetePublique } from "@/lib/server/langue";
import { moduleFermePour } from "@/lib/server/modules-tenant";
import type { RequestHandler } from "./$types";

function echapper(valeur: string): string {
  return valeur
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/** Reprend les paramètres d'attribution de la page hôte dans l'iframe. */
function lireAttribution(params: URLSearchParams): Record<string, string> {
  const attribution: Record<string, string> = {};
  for (const cle of ["utm_source", "utm_medium", "utm_campaign", "code"]) {
    const valeur = (params.get(cle) ?? "").trim().slice(0, 60);
    if (valeur) attribution[cle] = valeur;
  }
  return attribution;
}

export const GET: RequestHandler = async (event) => {
  const { url } = event;
  const langue = langueRequetePublique(event);
  const t = traductionsWidget(langue);
  const slug = (url.searchParams.get("tenant") ?? "").trim();
  if (!slug) {
    return new Response(t.tenantManquant, { status: 400 });
  }
  const themeParam = (url.searchParams.get("theme") ?? "auto").toLowerCase();
  const theme = ["clair", "sombre", "auto"].includes(themeParam)
    ? themeParam
    : "auto";

  const tenant = await new DrizzleTenantRepository().trouverParSlug(slug);
  if (!tenant || tenant.statut !== "actif" || tenant.ventesSuspendues) {
    return new Response(t.siteIndisponible, { status: 404 });
  }
  // SC-011 : module « Site et paiement » fermé = widget retiré des sites
  // externes, même si l'iframe est déjà embarquée ailleurs.
  if (await moduleFermePour(tenant.id, "site_paiement")) {
    return new Response(t.siteIndisponible, { status: 404 });
  }

  const aujourdHui = new Date().toISOString().slice(0, 10);
  const nom = echapper(tenant.nom);
  const slugSur = echapper(tenant.slug);
  const attribution = lireAttribution(url.searchParams);
  const champsAttribution = Object.entries(attribution)
    .map(([cle, valeur]) => `<input type="hidden" name="${cle}" value="${echapper(valeur)}">`)
    .join("\n    ");

  const html = `<!doctype html>
<html lang="${langue}" dir="${dirDe(langue)}" data-theme="${theme}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${tf(t.titreDocument, { nom }, langue)}</title>
<style>
  :root { color-scheme: light; --fond: #f7f7f5; --texte: #1d2524; --douce: #5f6b69; --surface: #fff; --bord: #e3e7e5; --champ: #cfd8d5; --accent: #0e7c6b; --pied: #6b7774; }
  [data-theme="sombre"] { color-scheme: dark; --fond: #0f1514; --texte: #eef3f1; --douce: #a8b5b1; --surface: #18201f; --bord: #2b3735; --champ: #3a4845; --accent: #3fc7ad; --pied: #93a19d; }
  @media (prefers-color-scheme: dark) {
    [data-theme="auto"] { color-scheme: dark; --fond: #0f1514; --texte: #eef3f1; --douce: #a8b5b1; --surface: #18201f; --bord: #2b3735; --champ: #3a4845; --accent: #3fc7ad; --pied: #93a19d; }
  }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: system-ui, -apple-system, "Segoe UI", sans-serif; background: var(--fond); color: var(--texte); }
  main { max-width: 560px; margin: 0 auto; padding: 28px 20px; }
  h1 { font-size: 1.45rem; margin: 0 0 4px; }
  p { color: var(--douce); margin: 0 0 20px; }
  form { display: grid; gap: 14px; background: var(--surface); border: 1px solid var(--bord); border-radius: 18px; padding: 20px; }
  label { display: grid; gap: 5px; font-size: .85rem; font-weight: 600; }
  input, select { width: 100%; min-height: 44px; border: 1px solid var(--champ); border-radius: 10px; padding: 8px 10px; font: inherit; background: var(--surface); color: var(--texte); }
  button { min-height: 46px; border: 0; border-radius: 999px; background: var(--accent); color: var(--fond); font: inherit; font-weight: 700; cursor: pointer; }
  small { color: var(--pied); }
</style>
</head>
<body>
<main>
  <h1>${tf(t.titre, { nom }, langue)}</h1>
  <p>${t.intro}</p>
  <form action="/reserver" method="GET" target="_top">
    <input type="hidden" name="tenant" value="${slugSur}">
    <input type="hidden" name="widget" value="1">
    ${champsAttribution}
    <label>${t.arrivee}<input type="date" name="debut" min="${aujourdHui}" required></label>
    <label>${t.depart}<input type="date" name="fin" min="${aujourdHui}" required></label>
    <label>${t.voyageurs}<input type="number" name="voyageurs" min="1" max="20" value="2"></label>
    <button type="submit">${t.voirDisponibilites}</button>
    <small>${t.sansPaiement}</small>
  </form>
</main>
</body>
</html>`;

  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "public, max-age=60",
    },
  });
};
