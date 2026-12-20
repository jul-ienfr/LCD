<script lang="ts">
  import { formaterDate, formaterEuros, formaterPourcentage } from "@/lib/i18n/formater";
  import { formaterMessage as tf } from "@/lib/i18n/message";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
  const t = $derived(data.t);
  const pourcent = (valeur: number | null) =>
    valeur === null ? "—" : formaterPourcentage(valeur, data.langue);
</script>

<svelte:head>
  <title>{tf(t.titreMeta, { periode: data.rapport.periode.libelle })}</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-5xl space-y-8 px-6 py-12">
  <header class="space-y-2">
    <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">
      {t.surtitre}
    </p>
    <h1 class="text-3xl font-semibold tracking-tight">
      {tf(t.titre, { periode: data.rapport.periode.libelle })}
    </h1>
    <p class="text-encre-douce">
      {tf(t.lectureSeule, { date: formaterDate(data.expireLe, data.langue) })}
    </p>
  </header>

  <section class="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
    <div class="ui-carte"><p class="text-sm text-encre-faine">{t.logements}</p><p class="mt-1 text-2xl font-semibold">{data.rapport.global.logements}</p></div>
    <div class="ui-carte"><p class="text-sm text-encre-faine">{t.nuitsVendues}</p><p class="mt-1 text-2xl font-semibold">{data.rapport.global.nuitsVendues}</p></div>
    <div class="ui-carte"><p class="text-sm text-encre-faine">{t.occupation}</p><p class="mt-1 text-2xl font-semibold">{pourcent(data.rapport.global.tauxOccupation)}</p></div>
    <div class="ui-carte"><p class="text-sm text-encre-faine">{t.caTotal}</p><p class="mt-1 text-2xl font-semibold">{formaterEuros(data.rapport.global.caTotalCentimes, data.langue)}</p></div>
    <div class="ui-carte"><p class="text-sm text-encre-faine">{t.net}</p><p class="mt-1 text-2xl font-semibold">{formaterEuros(data.rapport.global.netCentimes, data.langue)}</p></div>
  </section>

  <section class="space-y-3">
    <h2 class="text-lg font-semibold">{t.detailParLogement}</h2>
    {#if data.rapport.lignes.length === 0}
      <p class="rounded-2xl border border-dashed border-bordure p-6 text-encre-douce">
        {t.aucuneDonnee}
      </p>
    {:else}
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <div class="overflow-x-auto rounded-2xl border border-bordure bg-surface" role="region" tabindex="0" aria-label={t.detailParLogement}>
        <table class="ui-tableau min-w-[760px]">
          <thead>
            <tr>
              <th>{t.colLogement}</th>
              <th class="text-end">{t.colNuits}</th>
              <th class="text-end">{t.colOccupation}</th>
              <th class="text-end">{t.colAdr}</th>
              <th class="text-end">{t.colCaTotal}</th>
              <th class="text-end">{t.colNet}</th>
            </tr>
          </thead>
          <tbody>
            {#each data.rapport.lignes as ligne (ligne.logementId)}
              <tr>
                <td>{ligne.logementNom}</td>
                <td class="text-end">{ligne.nuitsVendues}</td>
                <td class="text-end">{pourcent(ligne.tauxOccupation)}</td>
                <td class="text-end">{formaterEuros(ligne.adrCentimes ?? 0, data.langue)}</td>
                <td class="text-end">{formaterEuros(ligne.caTotalCentimes, data.langue)}</td>
                <td class="text-end font-medium">{formaterEuros(ligne.netCentimes, data.langue)}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  </section>
</main>
