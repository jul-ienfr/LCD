<script lang="ts">
  import { traductionsPrevisions } from "@/lib/i18n-previsions";
  import { traductionsZones } from "@/lib/i18n-zones";
  import Kpi from "@/lib/components/ui/kpi.svelte";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
  const t = $derived(traductionsPrevisions(data.langue));
  const tz = $derived(traductionsZones(data.langue));
</script>

<svelte:head>
  <title>{t.titrePage}</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-6xl space-y-8 px-6 py-12">
  <header class="space-y-2">
    <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">
      {t.titrePage}
    </p>
    <h1 class="text-3xl font-semibold tracking-tight">{t.titre(data.moisLibelle)}</h1>
    <p class="text-encre-douce">{t.description}</p>
    <a class="ui-lien-action inline-flex min-h-11 items-center text-sm" href={data.retour}>
      ← {t.retour}
    </a>
  </header>

  <div class="flex flex-wrap items-center gap-3">
    <a class="ui-bouton ui-bouton--secondaire ui-bouton--petit" href={data.precedent}>{t.precedent}</a>
    <a class="ui-bouton ui-bouton--secondaire ui-bouton--petit" href={data.courant}>{t.courant}</a>
    <a class="ui-bouton ui-bouton--secondaire ui-bouton--petit" href={data.suivant}>{t.suivant}</a>
  </div>

  <form class="flex flex-wrap items-end gap-3" method="GET" action="/hote/previsions">
    <input type="hidden" name="mois" value={data.mois} />
    <label class="space-y-1">
      <span class="ui-label">{t.horizon}</span>
      <select class="ui-champ py-2" name="horizon">
        {#each data.horizons as option (option.valeur)}
          <option value={option.valeur} selected={option.valeur === data.horizon}>
            {option.libelle}
          </option>
        {/each}
      </select>
    </label>
    {#if data.zones.length > 0}
      <label class="space-y-1">
        <span class="ui-label">{tz.colZone}</span>
        <select class="ui-champ py-2" name="zone">
          <option value="" selected={data.zone === ""}>—</option>
          {#each data.zones as zone (zone.id)}
            <option value={zone.id} selected={zone.id === data.zone}>{zone.nom}</option>
          {/each}
        </select>
      </label>
    {/if}
    <button class="ui-bouton ui-bouton--secondaire ui-bouton--petit" type="submit">
      {t.afficher}
    </button>
  </form>

  <section class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label={t.kpiCaTotal}>
    {#each data.kpis as kpi (kpi.libelle)}
      <Kpi libelle={kpi.libelle} valeur={kpi.valeur} note={kpi.note} />
    {/each}
  </section>

  <section class="space-y-3">
    <h2 class="text-lg font-semibold">{t.tableauTitre}</h2>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div
      class="overflow-x-auto rounded-2xl border border-bordure bg-surface"
      role="region"
      tabindex="0"
      aria-label={t.tableauTitre}
    >
      <table class="ui-tableau min-w-[860px]">
        <thead>
          <tr>
            <th>{t.colMois}</th>
            <th class="text-right">{t.colDispo}</th>
            <th class="text-right">{t.colReservees}</th>
            <th class="text-right">{t.colRestantes}</th>
            <th class="text-right">{t.colOccupation}</th>
            <th class="text-right">{t.colCa}</th>
            <th class="text-right">{t.colUpsells}</th>
            <th class="text-right">{t.colTotal}</th>
            <th class="text-right">{t.colPotentiel}</th>
          </tr>
        </thead>
        <tbody>
          {#each data.lignes as ligne (ligne.mois)}
            <tr>
              <td>{ligne.libelle}</td>
              <td class="text-right">{ligne.nuitsDisponibles}</td>
              <td class="text-right">{ligne.nuitsReservees}</td>
              <td class="text-right">{ligne.nuitsRestantes}</td>
              <td class="text-right">{ligne.occupation}</td>
              <td class="text-right">{ligne.caReserve}</td>
              <td class="text-right">{ligne.caUpsells}</td>
              <td class="text-right font-medium">{ligne.caTotal}</td>
              <td class="text-right text-encre-douce">{ligne.caPotentiel}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  </section>

  <section class="space-y-3">
    <h2 class="text-lg font-semibold">{t.upsellsTitre}</h2>
    {#if data.upsells.aucun}
      <p class="rounded-2xl border border-dashed border-bordure p-6 text-encre-douce">
        {t.upsellAucun}
      </p>
    {:else}
      <dl class="grid gap-4 sm:grid-cols-3">
        <div class="ui-carte">
          <dt class="text-sm text-encre-douce">{t.upsellTaux}</dt>
          <dd class="text-2xl font-semibold">{data.upsells.tauxAttache}</dd>
        </div>
        <div class="ui-carte">
          <dt class="text-sm text-encre-douce">{t.upsellParSejour}</dt>
          <dd class="text-2xl font-semibold">{data.upsells.parSejour}</dd>
        </div>
        <div class="ui-carte">
          <dt class="text-sm text-encre-douce">{t.upsellHistorique}</dt>
          <dd class="text-base font-medium">{data.upsells.historique}</dd>
        </div>
      </dl>
    {/if}
  </section>

  <section class="ui-carte space-y-2">
    <h2 class="text-lg font-semibold">{t.hypothesesTitre}</h2>
    <ul class="list-disc space-y-1 pl-5 text-sm text-encre-douce">
      {#each data.hypotheses as hypothese (hypothese)}
        <li>{hypothese}</li>
      {/each}
    </ul>
  </section>

  <section class="ui-carte space-y-2">
    <h2 class="text-lg font-semibold">{t.multiEntitesTitre}</h2>
    <p class="text-sm text-encre-douce">{t.multiEntitesTexte}</p>
  </section>
</main>
