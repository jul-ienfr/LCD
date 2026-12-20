<script lang="ts">
  import { formaterDate } from "@/lib/i18n/formater";
  import { formaterMessage as tf } from "@/lib/i18n/message";
  import { page } from "$app/state";
  import { alternates } from "@/lib/i18n/alternates";
  import { LANGUES_PUBLIQUES } from "@/domain/page-publique";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
  const t = $derived(data.t);

  /** URL canonique : origine + chemin, sans paramètre de langue. */
  const canonique = $derived(`${page.url.origin}${page.url.pathname}`);
  const liensAlternates = $derived(alternates(canonique, LANGUES_PUBLIQUES));

  const dateLongue = (iso: string) =>
    formaterDate(new Date(`${iso}T00:00:00Z`), data.langue, "long");
</script>

<svelte:head>
  <link rel="canonical" href={canonique} />
  {#each liensAlternates.liens as lien (lien.hreflang)}
    <link rel="alternate" hreflang={lien.hreflang} href={lien.href} />
  {/each}
  <title>{t.metaTitre}</title>
  <meta
    content={t.metaDescription}
    name="description"
  />
</svelte:head>

<main id="contenu" class="mx-auto max-w-4xl space-y-10 px-6 py-12">
  <header class="space-y-3">
    <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">
      {t.surtitre}
    </p>
    <h1 class="text-4xl font-semibold tracking-tight">
      {t.titre}
    </h1>
    <p class="max-w-2xl text-encre-douce">
      {t.intro}
    </p>
  </header>

  {#if data.obligations.length === 0}
    <p class="ui-carte text-encre-douce" role="status">
      {t.aucuneObligation}
    </p>
  {:else}
    <ol class="space-y-4" role="list">
      {#each data.obligations as obligation (obligation.code)}
        <li class="ui-carte space-y-3">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <h2 class="text-xl font-semibold">{obligation.titre}</h2>
            <span class="ui-etiquette">{obligation.portee}</span>
          </div>
          <p class="text-encre-douce">{obligation.resume}</p>
          {#if obligation.source}
            <p class="text-sm">
              <span class="text-encre-faine">{t.source}</span>
              <a
                class="inline-flex min-h-11 items-center underline"
                href={obligation.source.url}
                rel="noopener noreferrer"
                target="_blank"
              >
                {obligation.source.organisme} — {obligation.source.libelle}
              </a>
            </p>
            <p class="text-xs text-encre-faine">
              {tf(t.sourceMaj, { maj: dateLongue(obligation.source.majLe), revue: dateLongue(obligation.source.revueLe) }, data.langue)}
            </p>
          {/if}
        </li>
      {/each}
    </ol>
  {/if}

  <section class="space-y-3 border-t border-bordure pt-6 text-sm text-encre-douce">
    <h2 class="text-base font-semibold text-encre">{t.ceQueNeDitPas}</h2>
    <p>
      {t.avertissement}
    </p>
    <p class="flex flex-wrap gap-4">
      <a class="ui-lien-action inline-flex min-h-11 items-center" href="/aide"
        >{t.aideLimites}</a
      >
      <a class="ui-lien-action inline-flex min-h-11 items-center" href="/legales"
        >{t.mentionsLegales}</a
      >
      <a class="ui-lien-action inline-flex min-h-11 items-center" href="/reserver"
        >{t.reserver}</a
      >
    </p>
  </section>
</main>
