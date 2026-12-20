<script lang="ts">
  import { formaterDate } from "@/lib/i18n/formater";
  import { formaterMessage as tf } from "@/lib/i18n/message";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
  const t = $derived(data.t);

  const dateLongue = (iso: string) =>
    formaterDate(new Date(`${iso}T00:00:00Z`), data.langue, "long");
</script>

<svelte:head>
  <title>{t.titrePage}</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-5xl space-y-8 px-6 py-12">
  <header class="space-y-2">
    <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">
      {t.surtitre}
    </p>
    <h1 class="text-3xl font-semibold tracking-tight">{t.titre}</h1>
    <p class="text-encre-douce">
      {t.description}
    </p>
    <p class="text-sm">
      <a class="inline-flex min-h-11 items-center underline" href="/hote">{t.retour}</a>
    </p>
  </header>

  <section class="grid gap-4 sm:grid-cols-3">
    <div class="ui-carte">
      <p class="text-sm text-encre-douce">{t.kpiSuivis}</p>
      <p class="text-2xl font-semibold tabular-nums">{data.totalLogements}</p>
    </div>
    <div class="ui-carte">
      <p class="text-sm text-encre-douce">{t.kpiComplets}</p>
      <p class="text-2xl font-semibold tabular-nums">{data.complets}</p>
    </div>
    <div class="ui-carte">
      <p class="text-sm text-encre-douce">{t.kpiManquants}</p>
      <p class="text-2xl font-semibold tabular-nums">{data.manquants}</p>
    </div>
  </section>

  {#if data.lignes.length === 0}
    <p class="ui-carte text-sm text-encre-douce">
      {t.aucun}
    </p>
  {:else}
    <div class="overflow-x-auto rounded-2xl border border-bordure">
      <table class="ui-tableau min-w-[760px]">
        <thead>
          <tr>
            <th>{t.colLogement}</th>
            <th>{t.colEnregistrement}</th>
            <th>{t.colDpe}</th>
            <th>{t.colCopro}</th>
            <th>{t.colTaxe}</th>
            <th>{t.colPolice}</th>
            <th class="text-end">{t.colAvancement}</th>
          </tr>
        </thead>
        <tbody>
          {#each data.lignes as ligne (ligne.id)}
            <tr>
              <td>
                <p class="font-medium">{ligne.nom}</p>
                <p class="font-mono text-xs text-encre-faine">{ligne.code}{ligne.publication === "brouillon" ? ` · ${t.brouillon}` : ""}</p>
              </td>
              {#each ligne.obligations as obligation (obligation.code)}
                <td>
                  <a class="inline-flex min-h-11 items-center gap-2" href={obligation.lien}>
                    <span
                      aria-hidden="true"
                      class={obligation.fait
                        ? "text-green-700"
                        : "text-red-700"}
                    >
                      {obligation.fait ? "✓" : "✗"}
                    </span>
                    <span class="text-xs">
                      {obligation.fait ? t.fait : t.manquant}
                    </span>
                  </a>
                </td>
              {/each}
              <td class="text-end tabular-nums">
                {ligne.faites}/{ligne.total}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}

  {#if data.sources.length > 0}
    <section class="space-y-3">
      <h2 class="text-lg font-semibold">{t.sourcesTitre}</h2>
      <p class="text-sm text-encre-douce">
        {t.sourcesDescription}
      </p>
      <ul class="space-y-2 text-sm" role="list">
        {#each data.sources as obligation (obligation.code)}
          {#if obligation.source}
            <li class="flex flex-wrap items-center justify-between gap-2">
              <a
                class="inline-flex min-h-11 items-center underline"
                href={obligation.source.url}
                rel="noopener noreferrer"
                target="_blank"
              >
                {obligation.titre} — {obligation.source.organisme}
              </a>
              <span class="text-xs text-encre-faine">
                {tf(t.majLe, { date: dateLongue(obligation.source.majLe) }, data.langue)} ·
                {tf(t.consulteeLe, { date: dateLongue(obligation.source.revueLe) }, data.langue)}
              </span>
            </li>
          {/if}
        {/each}
      </ul>
      <p>
        <a class="ui-lien-action inline-flex min-h-11 items-center" href="/conformite"
          >{t.voirPublique}</a
        >
      </p>
    </section>
  {/if}
</main>
