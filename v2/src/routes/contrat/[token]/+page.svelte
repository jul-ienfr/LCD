<script lang="ts">
  import type { PageData } from "./$types";
  import { formaterAvecOptions, formaterEuros } from "@/lib/i18n/formater";
  import { formaterMessage as tf } from "@/lib/i18n/message";

  let { data }: { data: PageData } = $props();
  const t = $derived(data.t);

  const dateGeneration = $derived(
    formaterAvecOptions(new Date(), data.langue, {
      day: "2-digit",
      month: "long",
      year: "numeric",
    }),
  );

  function dateLongue(iso: string): string {
    return formaterAvecOptions(new Date(`${iso}T00:00:00.000Z`), data.langue, {
      day: "2-digit",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
  }
</script>

<svelte:head>
  <title>{t.titreMeta}</title>
  <meta name="robots" content="noindex, nofollow" />
</svelte:head>

{#if data.indisponible}
  <main id="contenu" class="mx-auto max-w-md space-y-4 px-4 py-16 text-center">
    <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">LCD Parc</p>
    <h1 class="text-2xl font-semibold tracking-tight">{t.lienIndisponible}</h1>
    <p class="text-encre-douce">
      {#if data.indisponible === "invalide"}
        {t.lienInvalide}
      {:else if data.indisponible === "reservation"}
        {t.reservationIndisponible}
      {:else}
        {t.logementIndisponible}
      {/if}
    </p>
    <a class="ui-lien-action text-sm" href="/">{t.retourAccueil}</a>
  </main>
{:else if data.contrat}
  <main id="contenu" class="mx-auto max-w-3xl space-y-8 px-6 py-12 print:max-w-none print:px-0">
    <header class="flex flex-wrap items-start justify-between gap-4 border-b border-bordure pb-6">
      <div class="space-y-1">
        <h1 class="text-3xl font-semibold tracking-tight">{t.titre}</h1>
        <p class="text-lg font-medium">{data.contrat.logement.nom}</p>
        <p class="text-sm text-encre-douce">{t.reference} {data.contrat.reference}</p>
      </div>
      <p class="text-xs text-encre-faine print:hidden">{t.imprimer}</p>
    </header>

    <section class="grid gap-4 sm:grid-cols-2">
      <div class="ui-carte">
        <h2 class="text-sm font-semibold uppercase tracking-wide text-encre-faine">{t.hote}</h2>
        <p class="mt-2 font-medium">{data.contrat.hote.nom}</p>
        {#if data.contrat.hote.adresse}<p class="text-sm text-encre-douce">{data.contrat.hote.adresse}</p>{/if}
      </div>
      <div class="ui-carte">
        <h2 class="text-sm font-semibold uppercase tracking-wide text-encre-faine">{t.voyageur}</h2>
        <p class="mt-2 font-medium">{data.contrat.voyageur.nom}</p>
        {#if data.contrat.voyageur.email}<p class="text-sm text-encre-douce">{data.contrat.voyageur.email}</p>{/if}
      </div>
    </section>

    <section class="ui-carte">
      <h2 class="text-sm font-semibold uppercase tracking-wide text-encre-faine">{t.logement}</h2>
      <p class="mt-2 font-medium">{data.contrat.logement.nom}</p>
      {#if data.contrat.logement.adresse}<p class="text-sm text-encre-douce">{data.contrat.logement.adresse}</p>{/if}
      <dl class="mt-4 grid gap-3 sm:grid-cols-4">
        <div><dt class="text-xs uppercase tracking-wide text-encre-faine">{t.arrivee}</dt><dd>{dateLongue(data.contrat.sejour.debut)}</dd></div>
        <div><dt class="text-xs uppercase tracking-wide text-encre-faine">{t.depart}</dt><dd>{dateLongue(data.contrat.sejour.fin)}</dd></div>
        <div><dt class="text-xs uppercase tracking-wide text-encre-faine">{t.nuits}</dt><dd>{data.contrat.sejour.nuits}</dd></div>
        <div><dt class="text-xs uppercase tracking-wide text-encre-faine">{t.voyageurs}</dt><dd>{data.contrat.sejour.voyageurs}</dd></div>
      </dl>
    </section>

    <section class="ui-carte">
      <h2 class="text-sm font-semibold uppercase tracking-wide text-encre-faine">{t.conditionsFinancieres}</h2>
      <dl class="mt-3 space-y-2 text-sm">
        <div class="flex justify-between"><dt>{t.montantSejour}</dt><dd class="font-medium">{formaterEuros(data.contrat.montantCentimes, data.langue)}</dd></div>
        {#if data.contrat.cautionCentimes !== null}
          <div class="flex justify-between"><dt>{t.depotGarantie}</dt><dd class="font-medium">{formaterEuros(data.contrat.cautionCentimes, data.langue)}</dd></div>
        {/if}
      </dl>
    </section>

    <section class="space-y-3">
      <h2 class="text-lg font-semibold">{t.clausesTitre}</h2>
      <ol class="list-decimal space-y-2 ps-5 text-sm text-encre-douce">
        {#each data.contrat.clauses as clause}
          <li>{clause}</li>
        {/each}
      </ol>
      <p class="text-xs text-encre-faine">
        {t.clausesNote}
      </p>
    </section>

    <section class="grid gap-6 border-t border-bordure pt-6 sm:grid-cols-2">
      <div class="space-y-8">
        <p class="text-sm font-semibold">{t.bonPourAccord}</p>
        <p class="text-xs text-encre-douce">{t.signature}</p>
        <div class="h-16 border-b border-bordure"></div>
      </div>
      <div class="space-y-8">
        <p class="text-sm font-semibold">{t.hote}</p>
        <p class="text-xs text-encre-douce">{t.signature}</p>
        <div class="h-16 border-b border-bordure"></div>
      </div>
    </section>

    <footer class="flex flex-wrap items-center justify-between gap-3 text-xs text-encre-faine">
      <p>{tf(t.genereLe, { date: dateGeneration })}</p>
      <a class="ui-lien-action print:hidden" href="/">LCD Parc</a>
    </footer>
  </main>
{/if}
