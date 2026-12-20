<script lang="ts">
  import { formaterMessage as tf } from "@/lib/i18n/message";
  import type { ActionData, PageData } from "./$types";

  let { data, form }: { data: PageData; form: ActionData } = $props();

  const tNav = $derived(data.tNav);
  const t = $derived(data.t);

  function libelle(cle: string | null, repli: string): string {
    if (!cle) return repli;
    const valeur = (t as unknown as Record<string, unknown>)[cle];
    return typeof valeur === "string" ? valeur : repli;
  }
</script>

<svelte:head>
  <title>{t.titreMeta}</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-6xl space-y-8 px-6 py-12">
  <header class="space-y-2">
    <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">
      {t.surtitre}
    </p>
    <h1 class="text-3xl font-semibold tracking-tight">{t.titre}</h1>
    <p class="max-w-3xl text-encre-douce">
      {t.intro}
    </p>
  </header>

  {#if data.ok === "config"}
    <p class="ui-alerte ui-alerte--ok" role="status">
      {t.configEnregistree}
    </p>
  {/if}
  {#if form?.message}
    <p
      class:ui-alerte--danger={!form.ok}
      class="ui-alerte"
      role="alert"
    >
      {form.message}
    </p>
  {/if}

  <section class="grid gap-4 md:grid-cols-2">
    <article class="ui-carte space-y-2">
      <h2 class="text-lg font-semibold">{t.fournisseur}</h2>
      <p class="text-sm">
        {t.etat}
        {#if data.fournisseur.configure}
          <span class="ui-badge ui-badge--accent">{t.configure}</span>
        {:else}
          <span class="ui-badge">{t.repliLocal}</span>
        {/if}
      </p>
      <p class="text-sm text-encre-douce">
        {t.endpoint} {data.fournisseur.hote ?? t.nonRenseigne}<br />
        {t.modeleStandardEnv} <code>{data.fournisseur.modeleEnv}</code><br />
        {t.modelePremiumEnv}
        <code>{data.fournisseur.modelePremiumEnv ?? t.nonRenseigne}</code>
      </p>
      <p class="text-xs text-encre-faine">
        {t.clesLlm}
      </p>
    </article>

    <article class="ui-carte space-y-2">
      <h2 class="text-lg font-semibold">{t.etatGlobal}</h2>
      <p class="text-sm">
        {#if data.configuration.actif}
          <span class="ui-badge ui-badge--accent">{t.generationActive}</span>
        {:else}
          <span class="ui-badge">{t.killSwitch}</span>
        {/if}
      </p>
      <p class="text-sm text-encre-douce">
        {data.configuration.actif
          ? t.generationPossible
          : t.generationRefusee}
      </p>
    </article>
  </section>

  <section class="ui-carte space-y-4">
    <h2 class="text-lg font-semibold">{t.configuration}</h2>
    <form method="POST" action="?/configurer" class="space-y-4">
      <label class="flex min-h-11 min-w-11 items-start gap-3 text-sm">
        <input
          class="mt-1"
          type="checkbox"
          name="actif"
          checked={data.configuration.actif}
        />
        <span>
          <span class="font-medium">{t.assistantActif}</span><br />
          <span class="text-encre-faine">
            {t.assistantActifAide}
          </span>
        </span>
      </label>

      <div class="grid gap-4 sm:grid-cols-2">
        <label class="ui-champ-groupe">
          <span class="ui-label">{t.modeleStandard}</span>
          <input
            class="ui-champ"
            name="modeleStandard"
            value={data.configuration.modeleStandard}
            placeholder={data.fournisseur.modeleEnv}
            maxlength="80"
            autocomplete="off"
          />
          <span class="text-xs text-encre-faine">
            {t.modeleStandardAide}
          </span>
        </label>
        <label class="ui-champ-groupe">
          <span class="ui-label">{t.modelePremium}</span>
          <input
            class="ui-champ"
            name="modelePremium"
            value={data.configuration.modelePremium}
            placeholder={data.fournisseur.modelePremiumEnv ?? t.nonRenseigne}
            maxlength="80"
            autocomplete="off"
          />
          <span class="text-xs text-encre-faine">
            {t.modelePremiumAide}
          </span>
        </label>
      </div>

      <button class="ui-bouton ui-bouton--primaire" type="submit">
        {t.enregistrer}
      </button>
    </form>
  </section>

  <section class="space-y-3">
    <div>
      <h2 class="text-xl font-semibold">{t.reglesRoutage}</h2>
      <p class="text-sm text-encre-douce">
        {t.reglesIntro}
      </p>
    </div>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div role="region" tabindex="0" aria-label={tNav.tableauDefilant}  class="overflow-x-auto rounded-carte border border-bordure bg-surface">
      <table class="w-full min-w-[820px] text-start text-sm">
        <thead
          class="border-b border-bordure text-xs uppercase tracking-wide text-encre-faine"
        >
          <tr>
            <th class="p-3">{t.colIntention}</th>
            <th class="p-3">{t.colTon}</th>
            <th class="p-3">{t.colNiveau}</th>
            <th class="p-3">{t.colModele}</th>
            <th class="p-3">{t.colCout}</th>
            <th class="p-3">{t.colRaison}</th>
          </tr>
        </thead>
        <tbody>
          {#each data.routage as ligne (`${ligne.intention}-${ligne.ton}`)}
            <tr class="border-b border-bordure last:border-0">
              <td class="p-3 font-medium"
                >{libelle(ligne.intentionCle, ligne.intentionLibelle)}</td
              >
              <td class="p-3">{libelle(ligne.tonCle, ligne.tonLibelle)}</td>
              <td class="p-3">
                <span
                  class:ui-badge--accent={ligne.niveau !== "local"}
                  class="ui-badge"
                >
                  {ligne.niveau}
                </span>
              </td>
              <td class="p-3 font-mono text-xs">
                {ligne.modeleEffectif}
                {#if ligne.modeleEffectif === "local"}
                  <span class="ms-1 font-sans text-encre-faine">{t.repli}</span>
                {/if}
              </td>
              <td class="p-3"
                >{ligne.cout === 0
                  ? t.coutGratuit
                  : tf(t.coutCentimes, { n: ligne.cout })}</td
              >
              <td class="p-3 text-xs text-encre-douce"
                >{libelle(ligne.raisonCle, ligne.raison)}</td
              >
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  </section>

  <nav class="flex flex-wrap gap-4 text-sm">
    <a class="ui-lien-action" href="/supervision">{t.lienSupervision}</a>
    <a class="ui-lien-action" href="/hote/assistant">{t.lienAssistantHote}</a>
    <a class="ui-lien-action" href="/journal">{t.lienJournal}</a>
  </nav>
</main>
