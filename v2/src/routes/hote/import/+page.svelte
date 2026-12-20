<script lang="ts">
  import { formaterMessage as tf } from "@/lib/i18n/message";
  import type { ActionData, PageData } from "./$types";

  let { data, form }: { data: PageData; form: ActionData } = $props();
  const t = $derived(data.t);
</script>

<svelte:head>
  <title>{t.titrePage}</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-4xl space-y-8 px-6 py-12">
  <header class="space-y-2">
    <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">
      {t.surtitre}
    </p>
    <h1 class="text-3xl font-semibold tracking-tight">{t.titre}</h1>
    <p class="text-encre-douce">
      {t.description}
    </p>
    <p class="text-sm">
      <a class="inline-flex min-h-11 items-center underline" href="/hote/onboarding">{t.retour}</a>
    </p>
  </header>

  {#if form?.erreurs.length}
    <section role="alert" class="ui-alerte ui-alerte--danger space-y-2" data-rapport-import>
      <p class="font-medium">{form.message}</p>
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <ul
        class="max-h-64 space-y-1 overflow-y-auto text-sm"
        role="region"
        tabindex="0"
        aria-label={t.erreursAria}
      >
        {#each form.erreurs as erreur (erreur.ligne + erreur.message)}
          <li>{tf(t.ligne, { n: erreur.ligne, message: erreur.message }, data.langue)}</li>
        {/each}
      </ul>
    </section>
  {:else if form?.message}
    <p role="status" class="ui-alerte ui-alerte--ok" data-rapport-import>{form.message}</p>
  {/if}

  <section class="ui-carte space-y-4">
    <div>
      <h2 class="text-lg font-semibold">{t.logements}</h2>
      <p class="mt-1 text-sm text-encre-douce">
        {t.logementsAide}
      </p>
    </div>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <pre role="region" tabindex="0" aria-label={t.exempleCsv} class="overflow-x-auto rounded-xl bg-surface-2 p-3 text-xs"><code>code,nom,adresse
appart-1,Studio centre,12 rue des Lilas
appart-2,Duplex gare,</code></pre>
    <form enctype="multipart/form-data" method="POST" action="?/logements">
      <label class="block space-y-2">
        <span class="ui-label">{t.fichierLogements}</span>
        <input accept=".csv,text/csv" class="ui-champ min-h-11" name="fichier" required type="file" />
      </label>
      <button class="ui-bouton ui-bouton--primaire mt-4" type="submit">
        {t.importerLogements}
      </button>
    </form>
  </section>

  <section class="ui-carte space-y-4">
    <div>
      <h2 class="text-lg font-semibold">{t.reservations}</h2>
      <p class="mt-1 text-sm text-encre-douce">
        {t.reservationsAide}
      </p>
    </div>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <pre role="region" tabindex="0" aria-label={t.exempleCsv} class="overflow-x-auto rounded-xl bg-surface-2 p-3 text-xs"><code>ref,logement,debut,fin,client_nom,voyageurs,montant_centimes
R-2026-001,appart-1,2026-12-01,2026-12-05,Ada,2,45000</code></pre>
    <form enctype="multipart/form-data" method="POST" action="?/reservations">
      <label class="block space-y-2">
        <span class="ui-label">{t.fichierReservations}</span>
        <input accept=".csv,text/csv" class="ui-champ min-h-11" name="fichier" required type="file" />
      </label>
      <button class="ui-bouton ui-bouton--primaire mt-4" type="submit">
        {t.importerReservations}
      </button>
    </form>
    <p class="text-xs text-encre-faine">
      {tf(t.dispo, { n: data.logements.length, liste: data.logements.map((logement) => logement.code).join(", ") || t.aucun }, data.langue)}
    </p>
  </section>
</main>
