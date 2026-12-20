<script lang="ts">
  import { formaterMessage as tf } from "@/lib/i18n/message";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
  const t = $derived(data.t);
</script>

<svelte:head>
  <title>{tf(t.villesTitreMeta, { nom: data.tenant.nom })}</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-3xl space-y-8 px-6 py-12">
  <header class="space-y-2">
    <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">{t.villesSurtitre}</p>
    <h1 class="text-3xl font-semibold tracking-tight">{t.villesTitre}</h1>
    <a class="inline-flex min-h-11 items-center text-sm underline" href={`/site/${data.tenant.slug}`}>{t.retourSite}</a>
  </header>

  {#if data.villes.length === 0}
    <p class="text-encre-douce">{t.villesVide}</p>
  {:else}
    <ul class="space-y-4">
      {#each data.villes as ville (ville.slug)}
        <li class="ui-carte space-y-2">
          <h2 class="text-xl font-semibold">
            <a class="underline" href={`/site/${data.tenant.slug}/${ville.slug}`}>{ville.titre}</a>
          </h2>
          {#if ville.resume}<p class="text-encre-douce">{ville.resume}</p>{/if}
        </li>
      {/each}
    </ul>
  {/if}
</main>
