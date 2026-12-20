<script lang="ts">
  import NavSuperAdmin from "@/lib/components/nav-super-admin.svelte";
  import { formaterMessage as tf } from "@/lib/i18n/message";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
  const tNav = $derived(data.tNav);
  const t = $derived(data.t);
</script>

<svelte:head>
  <title>{t.titreMeta}</title>
</svelte:head>

<main id="contenu" class="mx-auto flex w-full max-w-6xl flex-col gap-6 px-6 py-12">
  <NavSuperAdmin actif="journaux" libelles={data.tNav} />

  <header class="space-y-2">
    <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">
      {t.surtitre}
    </p>
    <h1 class="text-3xl font-semibold tracking-tight">{t.titre}</h1>
    <p class="text-encre-douce">
      {t.intro}
    </p>
  </header>

  {#if data.indisponible}
    <p role="status" class="ui-alerte ui-alerte--alerte">
      {t.indisponible}
    </p>
  {:else}
    <form class="ui-carte flex flex-wrap items-end gap-3 p-4" method="get">
      <label class="space-y-2 text-sm">
        <span class="ui-label">{t.niveau}</span>
        <select class="ui-champ" name="niveau">
          <option value="" selected={!data.filtres.niveau}>{t.tous}</option>
          <option value="info" selected={data.filtres.niveau === "info"}>
            {t.info}
          </option>
          <option value="error" selected={data.filtres.niveau === "error"}>
            {t.erreurs}
          </option>
        </select>
      </label>
      <label class="min-w-56 flex-1 space-y-2 text-sm">
        <span class="ui-label">{t.messageContient}</span>
        <input
          class="ui-champ"
          maxlength="80"
          name="q"
          placeholder={t.messagePlaceholder}
          defaultValue={data.filtres.q}
        />
      </label>
      <button class="ui-bouton ui-bouton--primaire" type="submit">
        {t.filtrer}
      </button>
      {#if data.filtres.requestId}
        <p class="w-full text-sm text-encre-douce">
          {tf(t.filtreActif, { id: data.filtres.requestId })}
          · <a class="underline" href="/supervision/journaux">{t.retirer}</a>
        </p>
        <input type="hidden" name="requestId" value={data.filtres.requestId} />
      {/if}
    </form>

    <p class="text-sm text-encre-douce">
      {tf(t.lignesAffichees, { n: data.entrees.length })}
    </p>

    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div
      role="region"
      tabindex="0" aria-label={tNav.tableauDefilant}
      class="overflow-x-auto rounded-2xl border border-bordure bg-surface"
    >
      <table class="ui-tableau min-w-[900px]">
        <thead>
          <tr>
            <th>{t.colDate}</th>
            <th>{t.colNiveau}</th>
            <th>{t.colMessage}</th>
            <th>{t.colContexte}</th>
            <th>{t.colRequete}</th>
          </tr>
        </thead>
        <tbody>
          {#each data.entrees as entree (entree.id)}
            <tr class="align-top">
              <td class="whitespace-nowrap tabular-nums">{entree.date}</td>
              <td>
                {#if entree.niveau === "error"}
                  <span class="ui-badge ui-badge--danger">{t.niveauErreur}</span>
                {:else}
                  <span class="ui-badge">{t.niveauInfo}</span>
                {/if}
              </td>
              <td class="font-mono text-xs">{entree.message}</td>
              <td class="text-xs">
                {#if entree.contexteVide}
                  —
                {:else}
                  <details>
                    <summary
                      class="flex min-h-11 min-w-11 cursor-pointer items-center text-encre-douce"
                    >
                      {t.voir}
                    </summary>
                    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
                    <pre
                      role="region"
                      tabindex="0"
                      aria-label={t.contexte}
                      class="mt-2 max-w-md overflow-x-auto whitespace-pre-wrap break-all rounded-lg bg-fond p-2">{entree.contexteTexte}</pre>
                  </details>
                {/if}
              </td>
              <td class="font-mono text-xs text-encre-faine">
                {entree.requestId ?? "—"}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</main>
