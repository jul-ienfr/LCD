<script lang="ts">
  import NavSuperAdmin from "@/lib/components/nav-super-admin.svelte";
  import { formaterMessage as tf } from "@/lib/i18n/message";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
  const tNav = $derived(data.tNav);
  const t = $derived(data.t);
  const langue = $derived(data.langue);

  const classes: Record<string, string> = {
    configure: "ui-badge ui-badge--ok",
    absent: "ui-badge",
    defaut_local: "ui-badge ui-badge--alerte",
    alerte: "ui-badge ui-badge--danger",
  };
</script>

<svelte:head>
  <title>{t.titrePage}</title>
</svelte:head>

<main id="contenu" class="mx-auto flex w-full max-w-4xl flex-col gap-6 px-6 py-12">
  <NavSuperAdmin actif="/secrets" />

  <header class="space-y-2">
    <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">
      {t.surtitre}
    </p>
    <h1 class="text-3xl font-semibold tracking-tight">{t.titre}</h1>
    <p class="text-encre-douce">
      {t.intro}
    </p>
  </header>

  <div class="flex flex-wrap gap-2 text-xs">
    {#each data.compte as entree (entree.etat)}
      <span class={classes[entree.etat]}>
        {entree.libelle} : {entree.nombre}
      </span>
    {/each}
  </div>

  {#if data.alerteProduction}
    <p role="alert" class="ui-alerte ui-alerte--danger">
      {tf(t.alerteProduction, { n: data.nombreAlertes }, langue)}
    </p>
  {/if}

  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div role="region" tabindex="0" aria-label={tNav.tableauDefilant}  class="overflow-x-auto rounded-2xl border border-bordure bg-surface">
    <table class="ui-tableau min-w-[680px]">
      <thead>
        <tr>
          <th>{t.colVariable}</th>
          <th>{t.colEtat}</th>
          <th>{t.colConstat}</th>
        </tr>
      </thead>
      <tbody>
        {#each data.items as item (item.cle)}
          <tr>
            <td class="font-mono text-xs">{item.cle}</td>
            <td><span class={classes[item.etat]}>{item.libelle}</span></td>
            <td class="text-encre-douce">{item.note}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>

  <section class="ui-carte text-sm text-encre-douce">
    <h2 class="text-lg font-semibold text-encre">{t.rotationTitre}</h2>
    <p class="mt-2">
      {t.rotationTexte1}
      <code>/api/ready</code> {t.rotationTexte2}
      <a class="ui-lien-action" href="/hote/securite">{t.securite}</a>.
    </p>
    <p class="mt-2">
      <code>MIGRATION_DATABASE_URL</code> {t.migrationNote}
    </p>
  </section>
</main>
