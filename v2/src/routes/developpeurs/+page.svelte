<script lang="ts">
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
  const t = $derived(data.t);
</script>

<svelte:head>
  <title>{t.titreMeta}</title>
  <meta content={t.metaDescription} name="description" />
</svelte:head>

<main id="contenu" class="mx-auto max-w-4xl space-y-10 px-6 py-12">
  <header class="space-y-3">
    <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">
      {t.surtitre}
    </p>
    <h1 class="text-3xl font-semibold tracking-tight">{t.titre}</h1>
    <p class="text-encre-douce">
      {t.intro}
    </p>
    <p class="text-sm">
      <a class="inline-flex min-h-11 items-center underline" href="/api/v1/openapi">{t.lienOpenapi}</a>
      ·
      <a class="inline-flex min-h-11 items-center underline" href="/hote/integrations/api">{t.lienCles}</a>
    </p>
  </header>

  <section class="space-y-3">
    <h2 class="text-xl font-semibold">{t.authTitre}</h2>
    <p class="text-encre-douce">
      {t.authTexte}
    </p>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <pre role="region" tabindex="0" aria-label={t.exempleCodeAria} class="overflow-x-auto rounded-xl bg-surface-2 p-4 text-sm"><code>curl -H "Authorization: Bearer lcd_votre_cle" \
  https://votre-domaine.fr/api/v1/logements</code></pre>
  </section>

  <section class="space-y-3">
    <h2 class="text-xl font-semibold">{t.scopesTitre}</h2>
    <p class="text-encre-douce">
      {t.scopesTexte}
    </p>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div role="region" tabindex="0" aria-label={t.tableauDefilantAria} class="overflow-x-auto rounded-2xl border border-bordure">
      <table class="ui-tableau min-w-[420px]">
        <thead>
          <tr><th>{t.colScope}</th><th>{t.colRessource}</th></tr>
        </thead>
        <tbody>
          <tr><td><code>logements:lire</code></td><td>{t.ressourceLogements}</td></tr>
          <tr><td><code>reservations:lire</code></td><td>{t.ressourceReservations}</td></tr>
          <tr><td><code>disponibilites:lire</code></td><td>{t.ressourceDisponibilites}</td></tr>
          <tr><td><code>prix:lire</code></td><td>{t.ressourcePrix}</td></tr>
          <tr><td><code>proprietaires:lire</code></td><td>{t.ressourceProprietaires}</td></tr>
          <tr><td><code>releves:lire</code></td><td>{t.ressourceReleves}</td></tr>
        </tbody>
      </table>
    </div>
  </section>

  <section class="space-y-3">
    <h2 class="text-xl font-semibold">{t.endpointsTitre}</h2>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div role="region" tabindex="0" aria-label={t.tableauDefilantAria} class="overflow-x-auto rounded-2xl border border-bordure">
      <table class="ui-tableau min-w-[620px]">
        <thead>
          <tr><th>{t.colMethode}</th><th>{t.colChemin}</th><th>{t.colParametres}</th></tr>
        </thead>
        <tbody>
          <tr><td>GET</td><td><code>/api/v1/logements</code></td><td><code>page</code>, <code>limite</code></td></tr>
          <tr><td>GET</td><td><code>/api/v1/reservations</code></td><td><code>logementId</code>, <code>debut</code>, <code>fin</code>, pagination</td></tr>
          <tr><td>GET</td><td><code>/api/v1/disponibilites</code></td><td><code>logementId</code>, <code>debut</code>, <code>fin</code> (requis)</td></tr>
          <tr><td>GET</td><td><code>/api/v1/prix</code></td><td><code>logementId</code>, <code>debut</code>, <code>fin</code> (requis)</td></tr>
          <tr><td>GET</td><td><code>/api/v1/proprietaires</code></td><td><code>page</code>, <code>limite</code></td></tr>
          <tr><td>GET</td><td><code>/api/v1/releves</code></td><td><code>moisDebut</code>, <code>moisFin</code>, pagination</td></tr>
        </tbody>
      </table>
    </div>
  </section>

  <section class="space-y-3">
    <h2 class="text-xl font-semibold">{t.paginationTitre}</h2>
    <p class="text-encre-douce">
      {t.paginationTexte}
    </p>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <pre role="region" tabindex="0" aria-label={t.paginationExempleAria} class="overflow-x-auto rounded-xl bg-surface-2 p-4 text-sm"><code>&#123;
  "data": [ … ],
  "pagination": &#123; "page": 1, "limite": 50, "total": 120, "pages": 3 &#125;
&#125;</code></pre>
  </section>

  <section class="space-y-3">
    <h2 class="text-xl font-semibold">{t.erreursTitre}</h2>
    <p class="text-encre-douce">
      {t.erreursForme} <code>&#123; "erreur": &#123; "code", "message" &#125;, "requestId" &#125;</code>.
      {t.erreursTexte}
    </p>
    <ul class="list-disc space-y-1 ps-5 text-sm text-encre-douce">
      <li><code>400</code> {t.erreur400}</li>
      <li><code>401</code> {t.erreur401}</li>
      <li><code>403</code> {t.erreur403}</li>
      <li><code>404</code> {t.erreur404}</li>
      <li><code>429</code> {t.erreur429}</li>
    </ul>
  </section>

  <section class="space-y-3">
    <h2 class="text-xl font-semibold">{t.mcpTitre}</h2>
    <p class="text-encre-douce">
      {t.mcpTexte}
    </p>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <pre role="region" tabindex="0" aria-label={t.exempleCodeAria} class="overflow-x-auto rounded-xl bg-surface-2 p-4 text-sm"><code>LCD_API_URL=https://votre-domaine.fr \
LCD_API_KEY=lcd_votre_cle \
npm run mcp:lecture</code></pre>
    <p class="text-sm text-encre-douce">
      {t.mcpOutils} <code>lister_logements</code>,
      <code>lister_reservations</code>, <code>lister_disponibilites</code>,
      <code>lister_prix</code>, <code>lister_proprietaires</code>,
      <code>lister_releves</code>. {t.mcpOutilsTexte}
    </p>
  </section>

  <section class="space-y-3">
    <h2 class="text-xl font-semibold">{t.webhooksTitre}</h2>
    <p class="text-encre-douce">
      {t.webhooksTexte} <a class="inline-flex min-h-11 items-center underline" href="/hote/integrations">{t.webhooksLien}</a>.
    </p>
  </section>

  <section class="space-y-3">
    <h2 class="text-xl font-semibold">{t.widgetTitre}</h2>
    <p class="text-encre-douce">
      {t.widgetTexte}
    </p>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <pre role="region" tabindex="0" aria-label={t.widgetExtraitAria} class="overflow-x-auto rounded-xl bg-surface-2 p-4 text-sm"><code>&lt;script src="https://votre-domaine.fr/widget.js"
        data-tenant="lcd"
        data-theme="auto"
        data-hauteur="720"
        data-titre="{t.widgetExempleTitre}"&gt;&lt;/script&gt;</code></pre>
    <ul class="list-disc space-y-1 ps-5 text-sm text-encre-douce">
      <li><code>data-tenant</code> : {t.widgetParamTenant}</li>
      <li><code>data-theme</code> : {t.widgetParamTheme}</li>
      <li><code>data-hauteur</code> : {t.widgetParamHauteur}</li>
      <li><code>data-titre</code> : {t.widgetParamTitre}</li>
    </ul>
    <p class="text-sm text-encre-douce">
      {t.widgetModuleFerme}
    </p>
  </section>

  <footer class="border-t border-bordure pt-6 text-sm text-encre-faine">
    <p>
      {t.piedTexte}
    </p>
  </footer>
</main>
