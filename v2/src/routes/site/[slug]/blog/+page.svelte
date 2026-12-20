<script lang="ts">
  import { formaterDate } from "@/lib/i18n/formater";
  import { formaterMessage as tf } from "@/lib/i18n/message";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
  const t = $derived(data.t);
</script>

<svelte:head>
  <title>{tf(t.blogTitreMeta, { nom: data.tenant.nom })}</title>
  <meta name="description" content={t.blogDescription} />
</svelte:head>

<main id="contenu" class="mx-auto max-w-3xl space-y-8 px-6 py-12">
  <header class="space-y-2">
    <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">{t.blogSurtitre}</p>
    <h1 class="text-3xl font-semibold tracking-tight">{t.blogTitre}</h1>
    <a class="inline-flex min-h-11 items-center text-sm underline" href={`/site/${data.tenant.slug}`}>{t.retourSite}</a>
  </header>

  {#if data.articles.length === 0}
    <p class="text-encre-douce">{t.blogVide}</p>
  {:else}
    <ul class="space-y-4">
      {#each data.articles as article (article.slug)}
        <li class="ui-carte space-y-2">
          <h2 class="text-xl font-semibold">
            <a class="underline" href={`/site/${data.tenant.slug}/blog/${article.slug}`}>{article.titre}</a>
          </h2>
          {#if article.resume}
            <p class="text-encre-douce">{article.resume}</p>
          {/if}
          {#if article.publieAt}
            <p class="text-xs text-encre-faine">
              {tf(t.publieLe, { date: formaterDate(article.publieAt, data.langue) })}
            </p>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
</main>
