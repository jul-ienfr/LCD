<script lang="ts">
  import type { PageData } from "./$types";
  import GraphiqueBarres from "@/lib/components/ui/graphique-barres.svelte";
  import { formaterEuros } from "@/lib/format";
  import { formaterMessage as tf } from "@/lib/i18n/message";

  let { data }: { data: PageData } = $props();
  const tNav = $derived(data.tNav);
  const t = $derived(data.t);
  const langue = $derived(data.langue);
</script>

<svelte:head>
  <title>{tf(t.titrePage, { mois: data.moisLabel }, langue)}</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-4xl space-y-8 px-6 py-12">
  <header class="flex flex-wrap items-end justify-between gap-4">
    <div class="space-y-2">
      <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">{t.surtitre}</p>
      <h1 class="text-3xl font-semibold tracking-tight">{tf(t.titre, { mois: data.moisLabel }, langue)}</h1>
      <p class="text-encre-douce">
        {tf(t.resume, { n: data.vide ? 0 : data.logements.length, nom: data.nom }, langue)}
      </p>
    </div>
    <div class="flex flex-wrap items-center gap-3">
      <a class="ui-lien-action text-sm" href="/hote/securite">{t.securite}</a>
      <form method="POST" action="/logout"><button class="ui-bouton ui-bouton--fantome ui-bouton--petit" type="submit">{t.quitter}</button></form>
    </div>
  </header>

  {#if data.vide}
    <p role="status" class="ui-alerte ui-alerte--alerte">{t.aucunLogement}</p>
  {:else}
    <div class="flex flex-wrap items-center gap-3 text-sm">
      <a class="ui-bouton ui-bouton--secondaire ui-bouton--petit" href={`/proprio?mois=${data.moisPrecedent}`}>{t.moisPrecedent}</a>
      <a class="ui-bouton ui-bouton--secondaire ui-bouton--petit" href={`/proprio?mois=${data.moisCourant}`}>{t.moisCourant}</a>
      <a class="ui-bouton ui-bouton--secondaire ui-bouton--petit" href={`/proprio?mois=${data.moisSuivant}`}>{t.moisSuivant}</a>
      <a class="ui-bouton ui-bouton--secondaire ui-bouton--petit" href={`/api/exports/proprio?mois=${data.mois}`}>{t.exportCsv}</a>
      <a class="ui-bouton ui-bouton--secondaire ui-bouton--petit" href={`/api/proprio/releve?mois=${data.mois}`}>{t.relevePdf}</a>
      <a class="ui-bouton ui-bouton--secondaire ui-bouton--petit" href="/proprio/releves">{t.relevesArchives}</a>
      <a class="ui-bouton ui-bouton--secondaire ui-bouton--petit" href="/proprio/ha">{t.controleLogement}</a>
      <a class="ui-bouton ui-bouton--secondaire ui-bouton--petit" href="/proprio/reglages">{t.prolongation}</a>
      {#if data.estProprietaire}
        <a class="ui-bouton ui-bouton--secondaire ui-bouton--petit" href="/proprio/preuves">{t.preuves}</a>
      {/if}
    </div>

    <section class={data.estProprietaire ? "grid gap-4 sm:grid-cols-2 lg:grid-cols-3" : "grid gap-4 sm:grid-cols-3"}>
      <div class="ui-carte"><p class="text-sm text-encre-faine">{t.caReservations}</p><p class="mt-1 text-2xl font-semibold">{data.ca}</p><p class="text-xs text-encre-faine">{tf(t.sejours, { n: data.sejours }, langue)}</p></div>
      {#if data.estProprietaire}
        <div class="ui-carte"><p class="text-sm text-encre-faine">{t.commissionMandat}</p><p class="mt-1 text-2xl font-semibold">{data.commissionTotale}</p><p class="text-xs text-encre-faine">{t.tauxMandat}</p></div>
        <div class="ui-carte"><p class="text-sm text-encre-faine">{t.chargesMensuelles}</p><p class="mt-1 text-2xl font-semibold">{data.chargesTotales}</p><p class="text-xs text-encre-faine">{t.forfaitLogement}</p></div>
        <div class="ui-carte"><p class="text-sm text-encre-faine">{t.netProprietaire}</p><p class="mt-1 text-2xl font-semibold">{data.netTotal}</p><p class="text-xs text-encre-faine">{t.caMoinsCharges}</p></div>
      {:else}
        <div class="ui-carte"><p class="text-sm text-encre-faine">{t.htFacture}</p><p class="mt-1 text-2xl font-semibold">{data.ht}</p><p class="text-xs text-encre-faine">{tf(t.factures, { n: data.factures }, langue)}</p></div>
      {/if}
      <div class="ui-carte"><p class="text-sm text-encre-faine">{t.ttcFacture}</p><p class="mt-1 text-2xl font-semibold">{data.ttc}</p><p class="text-xs text-encre-faine">{t.taxeIncluse}</p></div>
    </section>

    <section class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <div class="ui-carte"><p class="text-sm text-encre-faine">{t.occupation}</p><p class="mt-1 text-2xl font-semibold">{data.occupation}</p><p class="text-xs text-encre-faine">{t.occupationAide}</p></div>
      <div class="ui-carte"><p class="text-sm text-encre-faine">{t.vacance}</p><p class="mt-1 text-2xl font-semibold">{data.vacance}</p><p class="text-xs text-encre-faine">{t.vacanceAide}</p></div>
      <div class="ui-carte"><p class="text-sm text-encre-faine">{t.rendementNet}</p><p class="mt-1 text-2xl font-semibold">{data.rendement}</p><p class="text-xs text-encre-faine">{t.rendementAide}</p></div>
      <div class="ui-carte"><p class="text-sm text-encre-faine">{t.netParNuit}</p><p class="mt-1 text-2xl font-semibold">{data.netParNuit}</p><p class="text-xs text-encre-faine">{t.netParNuitAide}</p></div>
    </section>

    <GraphiqueBarres
      titre={t.tendanceTitre}
      note={t.tendanceNote}
      points={data.serie.map((point) => ({
        libelle: point.libelle,
        valeur: point.netCentimes,
      }))}
      formatValeur={(valeur) => formaterEuros(valeur)}
      libelleDonnees={t.voirDonnees}
      enteteLibelle={t.enteteMois}
      enteteValeur={t.enteteNet}
    />

    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <section tabindex="0" aria-label={tNav.tableauDefilant}  class="overflow-x-auto rounded-carte border border-bordure bg-surface">
      <table class="w-full min-w-[760px] border-collapse text-sm">
        <thead>
          <tr class="border-b border-bordure bg-fond text-start">
            <th class="p-3">{t.colLogement}</th>
            <th class="p-3 text-end">{t.colSejours}</th>
            <th class="p-3 text-end">{t.colCa}</th>
            {#if data.estProprietaire}<th class="p-3 text-end">{t.colTaux}</th><th class="p-3 text-end">{t.colCommission}</th><th class="p-3 text-end">{t.colCharges}</th><th class="p-3 text-end">{t.colNet}</th><th class="p-3 text-end">{t.colRendement}</th><th class="p-3 text-end">{t.colOccupation}</th>{:else}<th class="p-3 text-end">{t.colHt}</th><th class="p-3 text-end">{t.colTtc}</th>{/if}
          </tr>
        </thead>
        <tbody>
          {#each data.logements as logement (logement.id)}
            <tr class="border-b border-bordure last:border-0">
              <td class="p-3 font-medium">{logement.nom}</td>
              <td class="p-3 text-end">{logement.sejours}</td>
              <td class="p-3 text-end">{logement.ca}</td>
              {#if data.estProprietaire}
                <td class="p-3 text-end">{logement.taux ?? "—"}</td>
                <td class="p-3 text-end">{logement.commission}</td>
                <td class="p-3 text-end">{logement.charges}</td>
                <td class="p-3 text-end font-semibold">{logement.net}</td>
                <td class="p-3 text-end">{logement.rendement}</td>
                <td class="p-3 text-end">{logement.occupation}</td>
              {:else}
                <td class="p-3 text-end">{logement.ht}</td>
                <td class="p-3 text-end">{logement.ttc}</td>
              {/if}
            </tr>
          {/each}
        </tbody>
      </table>
    </section>

    <section class="space-y-3">
      <h2 class="text-lg font-semibold">{t.projectionTitre}</h2>
      <p class="text-sm text-encre-douce">
        {t.projectionIntro}
      </p>
      {#if data.projection.length === 0}
        <p role="status" class="ui-alerte">{t.aucuneProjection}</p>
      {:else}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div role="region" tabindex="0" aria-label={tNav.tableauDefilant} class="overflow-x-auto rounded-2xl border border-bordure bg-surface">
          <table class="ui-tableau min-w-[560px]">
            <thead>
              <tr>
                <th>{t.enteteMois}</th>
                <th class="text-end">{t.colCaProjete}</th>
                <th class="text-end">{t.colCommission}</th>
                <th class="text-end">{t.colCharges}</th>
                <th class="text-end">{t.colNetProjete}</th>
              </tr>
            </thead>
            <tbody>
              {#each data.projection as point (point.mois)}
                <tr>
                  <td>{point.libelle}</td>
                  <td class="text-end">{point.ca}</td>
                  <td class="text-end">{point.commission}</td>
                  <td class="text-end">{point.charges}</td>
                  <td class="text-end font-semibold {point.netNegatif ? 'text-danger' : ''}">{point.net}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
    </section>

    <section class="space-y-3">
      <h2 class="text-lg font-semibold">{t.sejoursMois}</h2>
      {#if data.sejoursDetail.length === 0}
        <p role="status" class="ui-alerte">{t.aucunSejour}</p>
      {:else}
        <ul class="divide-y divide-bordure rounded-2xl border border-bordure bg-surface text-sm">
          {#each data.sejoursDetail as sejour (sejour.id)}
            <li class="flex flex-wrap items-center justify-between gap-2 p-3">
              <span class="font-medium">{sejour.ref}</span>
              <span>{sejour.logement}</span>
              <span class="text-encre-douce">{sejour.clientNom}</span>
              <span class="text-encre-douce">{sejour.debut} → {sejour.fin}</span>
              <span class="font-semibold">{sejour.montant}</span>
            </li>
          {/each}
        </ul>
      {/if}
    </section>
  {/if}
</main>
