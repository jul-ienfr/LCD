<script lang="ts">
  import BlocSite from "@/lib/site/blocs/BlocSite.svelte";
  import { formaterDate } from "@/lib/i18n/formater";
  import { formaterMessage as tf } from "@/lib/i18n/message";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
  const t = $derived(data.t);
</script>

<svelte:head>
  <title>{data.page.titre} — {data.tenant.nom}</title>
  {#if data.page.description}
    <meta name="description" content={data.page.description} />
  {/if}
</svelte:head>

<main id="contenu" class="mx-auto max-w-3xl space-y-8 px-6 py-12">
  <header class="space-y-2">
    <a class="inline-flex min-h-11 items-center text-sm underline" href={`/site/${data.tenant.slug}/blog`}>{t.articleRetour}</a>
    <h1 class="text-3xl font-semibold tracking-tight">{data.page.titre}</h1>
    {#if data.page.publieAt}
      <p class="text-xs text-encre-faine">
        {tf(t.publieLe, { date: formaterDate(data.page.publieAt, data.langue) })}
      </p>
    {/if}
  </header>

  {#each data.blocs as bloc (bloc.id)}
    <BlocSite {bloc} libelles={data.t} />
  {/each}

  <footer class="border-t border-bordure pt-4 text-sm">
    <a class="underline" href={`/site/${data.tenant.slug}`}>{t.articleAccueil}</a>
  </footer>
</main>
