<script lang="ts">
  import NavSuperAdmin from "@/lib/components/nav-super-admin.svelte";
  import { formaterMessage as tf } from "@/lib/i18n/message";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
  const tNav = $derived(data.tNav);
  const t = $derived(data.t);
  const langue = $derived(data.langue);
</script>

<svelte:head>
  <title>{t.titrePage}</title>
</svelte:head>

<main id="contenu" class="mx-auto flex w-full max-w-6xl flex-col gap-6 px-6 py-12">
  <NavSuperAdmin actif="/journal" />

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
        <span class="ui-label">{t.espace}</span>
        <select class="ui-champ" name="tenant">
          <option value="" selected={!data.filtres.tenant}>{t.tous}</option>
          {#each data.tenants as tenant (tenant.id)}
            <option value={tenant.id} selected={tenant.id === data.filtres.tenant}>{tenant.nom} ({tenant.slug})</option>
          {/each}
        </select>
      </label>
      <label class="min-w-56 flex-1 space-y-2 text-sm">
        <span class="ui-label">{t.actionContient}</span>
        <input
          class="ui-champ"
          maxlength="80"
          name="action"
          placeholder={t.actionPlaceholder}
          defaultValue={data.filtres.action}
        />
      </label>
      <button class="ui-bouton ui-bouton--primaire" type="submit">{t.filtrer}</button>
    </form>

    <p class="text-sm text-encre-douce">{tf(t.entreesAffichees, { n: data.entrees.length }, langue)}</p>

    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div role="region" tabindex="0" aria-label={tNav.tableauDefilant} class="overflow-x-auto rounded-2xl border border-bordure bg-surface">
      <table class="ui-tableau min-w-[900px]">
        <thead>
          <tr>
            <th>{t.colDate}</th>
            <th>{t.colEspace}</th>
            <th>{t.colAuteur}</th>
            <th>{t.colAction}</th>
            <th>{t.colCible}</th>
            <th>{t.colPayload}</th>
          </tr>
        </thead>
        <tbody>
          {#each data.entrees as entree (entree.id)}
            <tr class="align-top">
              <td class="whitespace-nowrap tabular-nums">{entree.date}</td>
              <td>
                {entree.espace}<br />
                <span class="text-xs text-encre-faine">{entree.slug}</span>
              </td>
              <td>{entree.qui}</td>
              <td class="font-mono text-xs">{entree.action}</td>
              <td class="text-xs">
                {entree.cible ?? "—"}{entree.ref ? ` · ${entree.ref}` : ""}
              </td>
              <td class="text-xs">
                {#if entree.payloadVide}
                  —
                {:else}
                  <details>
                    <summary class="flex min-h-11 min-w-11 cursor-pointer items-center text-encre-douce">{t.voir}</summary>
                    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
                    <pre role="region" tabindex="0" aria-label={t.chargeUtile} class="mt-2 max-w-md overflow-x-auto whitespace-pre-wrap break-all rounded-lg bg-fond p-2">{entree.payloadTexte}</pre>
                  </details>
                {/if}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</main>
