<script lang="ts">
  import { formaterMessage as tf } from "@/lib/i18n/message";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
  const t = $derived(data.t);
</script>

<svelte:head>
  <title>{tf(t.faqTitreMeta, { nom: data.tenant.nom })}</title>
  <meta name="description" content={t.faqDescription} />
</svelte:head>

<main id="contenu" class="mx-auto max-w-3xl space-y-8 px-6 py-12">
  <header class="space-y-2">
    <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">{t.faqSurtitre}</p>
    <h1 class="text-3xl font-semibold tracking-tight">{t.faqTitre}</h1>
    <a class="inline-flex min-h-11 items-center text-sm underline" href={`/site/${data.tenant.slug}`}>{t.retourSite}</a>
  </header>

  {#if data.questions.length === 0}
    <p class="text-encre-douce">{t.faqVide}</p>
  {:else}
    <div class="space-y-3">
      {#each data.questions as item (item.question)}
        <details class="rounded-2xl border border-bordure bg-surface p-4">
          <summary class="flex min-h-11 cursor-pointer items-center font-medium">{item.question}</summary>
          <p class="mt-2 whitespace-pre-line text-sm text-encre-douce">{item.reponse}</p>
        </details>
      {/each}
    </div>
  {/if}
</main>
