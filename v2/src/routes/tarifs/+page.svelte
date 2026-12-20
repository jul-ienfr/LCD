<script lang="ts">
  import { page } from "$app/state";
  import { alternates } from "@/lib/i18n/alternates";
  import { LANGUES_PUBLIQUES } from "@/domain/page-publique";
  import { formaterMessage as tf } from "@/lib/i18n/message";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
  const t = $derived(data.t);

  /** URL canonique : origine + chemin, sans paramètre de langue. */
  const canonique = $derived(`${page.url.origin}${page.url.pathname}`);
  const liensAlternates = $derived(alternates(canonique, LANGUES_PUBLIQUES));
</script>

<svelte:head>
  <link rel="canonical" href={canonique} />
  {#each liensAlternates.liens as lien (lien.hreflang)}
    <link rel="alternate" hreflang={lien.hreflang} href={lien.href} />
  {/each}
  <title>{t.titreMeta}</title>
  <meta
    content={t.metaDescription}
    name="description"
  />
</svelte:head>

<main id="contenu" class="mx-auto max-w-5xl space-y-12 px-6 py-12">
  <header class="space-y-3 text-center">
    <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">
      {t.surtitre}
    </p>
    <h1 class="text-4xl font-semibold tracking-tight">
      {t.titre}
    </h1>
    <p class="mx-auto max-w-2xl text-encre-douce">
      {t.intro}
    </p>
  </header>

  <section class="grid gap-6 md:grid-cols-3">
    {#each data.simulations as offre (offre.code)}
      <article class="ui-carte flex flex-col gap-4">
        <div>
          <h2 class="text-xl font-semibold">{offre.code}</h2>
          <p class="text-sm text-encre-faine">{offre.accroche}</p>
        </div>
        <p class="text-3xl font-semibold tabular-nums">
          {offre.mensuelFormate}
          <span class="text-sm font-normal text-encre-faine">{t.parMois}</span>
        </p>
        <p class="text-sm text-encre-douce">{offre.description}</p>
        <ul class="space-y-1 text-sm text-encre-douce">
          {#each offre.inclus as element (element)}
            <li>✓ {element}</li>
          {/each}
        </ul>
        <p class="mt-auto text-xs text-encre-faine">{offre.note}</p>
        <a
          class="ui-bouton ui-bouton--secondaire"
          href={`/reserver?offre=${offre.code.toLowerCase()}`}
        >
          {t.demanderDevis}
        </a>
      </article>
    {/each}
  </section>

  <section class="ui-carte space-y-4">
    <div>
      <h2 class="text-xl font-semibold">{t.budgetTitre}</h2>
      <p class="mt-1 text-sm text-encre-douce">
        {t.budgetTexte}
      </p>
    </div>
    <form class="grid gap-4 sm:grid-cols-[1fr_1fr_auto]" method="GET">
      <label class="space-y-2">
        <span class="ui-label">{t.logements}</span>
        <input
          class="ui-champ"
          max="50"
          min="1"
          name="logements"
          type="number"
          value={data.logements}
        />
      </label>
      <label class="space-y-2">
        <span class="ui-label">{t.caBrutMensuel}</span>
        <input
          class="ui-champ"
          min="0"
          name="ca"
          step="100"
          type="number"
          value={data.caEuros}
        />
      </label>
      <div class="flex items-end">
        <button class="ui-bouton ui-bouton--primaire" type="submit">
          {t.calculer}
        </button>
      </div>
    </form>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div role="region" tabindex="0" aria-label={t.tableauDefilant} class="overflow-x-auto rounded-2xl border border-bordure">
      <table class="ui-tableau min-w-[520px]">
        <thead>
          <tr><th>{t.colOffre}</th><th>{t.colMensuelEstime}</th><th>{t.colAnnuel}</th><th>{t.colHypothese}</th></tr>
        </thead>
        <tbody>
          {#each data.simulationsFormatees as simulation (simulation.code)}
            <tr>
              <td class="font-medium">{simulation.nom}</td>
              <td class="tabular-nums">{simulation.mensuel}</td>
              <td class="tabular-nums">{simulation.annuel}</td>
              <td class="text-xs text-encre-faine">{simulation.note}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    <p class="text-xs text-encre-faine">
      {tf(t.simulationRecap, { n: data.logements, ca: data.caBrutFormate })}
    </p>
  </section>

  <section class="ui-carte space-y-4">
    <div>
      <h2 class="text-xl font-semibold">{t.otaTitre}</h2>
      <p class="mt-1 text-sm text-encre-douce">
        {tf(t.otaTexte, { n: data.logements })}
      </p>
    </div>
    <form class="grid gap-4 sm:grid-cols-4" method="GET">
      <input name="logements" type="hidden" value={data.logements} />
      <label class="space-y-2">
        <span class="ui-label">{t.prixParNuit}</span>
        <input class="ui-champ" min="1" max="5000" name="prix" type="number" value={data.economie.prixNuitEuros} />
      </label>
      <label class="space-y-2">
        <span class="ui-label">{t.nuitsLoueesAn}</span>
        <input class="ui-champ" min="1" max="365" name="nuits" type="number" value={data.economie.nuitsParAn} />
      </label>
      <label class="space-y-2">
        <span class="ui-label">{t.commissionOta}</span>
        <input class="ui-champ" min="0" max="50" name="commission" type="number" value={data.economie.commissionPct} />
      </label>
      <div class="flex items-end">
        <button class="ui-bouton ui-bouton--primaire" type="submit">{t.comparer}</button>
      </div>
    </form>
    <table class="ui-tableau">
      <tbody>
        <tr><td>{t.caAnnuel}</td><td class="text-end tabular-nums">{data.economie.caAnnuel}</td></tr>
        <tr><td>{t.commissionAnnuelle}</td><td class="text-end tabular-nums">{data.economie.commissionAnnuelle}</td></tr>
        <tr><td>{t.abonnementAnnuel}</td><td class="text-end tabular-nums">{data.economie.abonnementAnnuel}</td></tr>
        <tr class="font-semibold">
          <td>{data.economie.rentable ? t.economieEstimee : t.surcoutEstime}</td>
          <td class="text-end tabular-nums" data-economie-ota>{data.economie.economieAnnuelle}</td>
        </tr>
      </tbody>
    </table>
    <p class="text-xs text-encre-faine">
      {t.comparaisonNote}
    </p>
  </section>

  <section class="ui-carte space-y-4">
    <div>
      <h2 class="text-xl font-semibold">{t.directOtaTitre}</h2>
      <p class="mt-1 text-sm text-encre-douce">
        {t.directOtaTexte}
      </p>
    </div>
    <form class="grid gap-4 sm:grid-cols-3" method="GET">
      <input type="hidden" name="logements" value={data.logements} />
      <label class="space-y-2">
        <span class="ui-label">{t.prixDirect}</span>
        <input class="ui-champ" min="0" max="10000" name="prixDirect" type="number" value={data.comparateur.prixDirectEuros} />
      </label>
      <label class="space-y-2">
        <span class="ui-label">{t.prixPlateforme}</span>
        <input class="ui-champ" min="0" max="10000" name="prixOta" type="number" value={data.comparateur.prixOtaEuros} />
      </label>
      <div class="flex items-end">
        <button class="ui-bouton ui-bouton--primaire" type="submit">{t.comparer}</button>
      </div>
    </form>
    <p class="text-sm" data-comparateur-direct-ota>
      {#if data.comparateur.egal}
        {t.prixIdentiques}
      {:else if data.comparateur.moinsCher === "direct"}
        {tf(t.directMoinsCher, {
          montant: data.comparateur.difference,
          pourcentage: data.comparateur.pourcentage,
        })}
      {:else}
        {tf(t.plateformeMoinsChere, {
          montant: data.comparateur.difference,
          pourcentage: data.comparateur.pourcentage,
        })}
      {/if}
    </p>
    <p class="text-xs text-encre-faine">
      {t.comparateurNote}
    </p>
  </section>

  <section class="space-y-4">
    <h2 class="text-2xl font-semibold">{t.faqTitre}</h2>
    <details class="rounded-2xl border border-bordure p-4">
      <summary class="flex min-h-11 cursor-pointer items-center font-medium">
        {t.faq1Q}
      </summary>
      <p class="mt-2 text-sm text-encre-douce">
        {t.faq1R}
      </p>
    </details>
    <details class="rounded-2xl border border-bordure p-4">
      <summary class="flex min-h-11 cursor-pointer items-center font-medium">
        {t.faq2Q}
      </summary>
      <p class="mt-2 text-sm text-encre-douce">
        {t.faq2R}
      </p>
    </details>
    <details class="rounded-2xl border border-bordure p-4">
      <summary class="flex min-h-11 cursor-pointer items-center font-medium">
        {t.faq3Q}
      </summary>
      <p class="mt-2 text-sm text-encre-douce">
        {t.faq3R}
      </p>
    </details>
    <details class="rounded-2xl border border-bordure p-4">
      <summary class="flex min-h-11 cursor-pointer items-center font-medium">
        {t.faq4Q}
      </summary>
      <p class="mt-2 text-sm text-encre-douce">
        {t.faq4R}
      </p>
    </details>
  </section>
</main>
