<script lang="ts">
  import { formaterDateHeure, formaterEuros } from "@/lib/i18n/formater";
  import { formaterMessage as tf } from "@/lib/i18n/message";
  import type { PageData } from "./$types";
  import ConfirmationAction from "@/lib/components/ui/confirmation-action.svelte";

  let { data }: { data: PageData } = $props();
  const tNav = $derived(data.tNav);
  const t = $derived(data.t);

  const dateCourte = (iso: string) =>
    formaterDateHeure(new Date(iso), data.langue, "short");
</script>

<svelte:head>
  <title>{t.titrePage}</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-6xl space-y-8 px-6 py-12">
  <header class="space-y-2">
    <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">
      {t.surtitre}
    </p>
    <h1 class="text-3xl font-semibold tracking-tight">
      {t.titre}
    </h1>
    <p class="text-encre-douce">
      {t.description}
    </p>
    <p class="text-sm">
      <a class="inline-flex min-h-11 items-center underline" href="/hote/integrations">{t.retour}</a>
    </p>
  </header>

  {#if data.ok}
    <p role="status" class="ui-alerte ui-alerte--ok">
      {data.ok === "1"
        ? t.okEnregistre
        : tf(t.okPurge, { n: data.ok }, data.langue)}
    </p>
  {/if}
  {#if data.erreur}
    <p role="alert" class="ui-alerte ui-alerte--danger">{data.erreur}</p>
  {/if}

  <section class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
    <article class="ui-carte">
      <p class="text-sm text-encre-douce">{t.kpiVisiteurs}</p>
      <p class="text-2xl font-semibold">{data.resume.visiteurs}</p>
    </article>
    <article class="ui-carte">
      <p class="text-sm text-encre-douce">{t.kpiEvenements}</p>
      <p class="text-2xl font-semibold">{data.resume.total}</p>
    </article>
    <article class="ui-carte">
      <p class="text-sm text-encre-douce">{t.kpiConversions}</p>
      <p class="text-2xl font-semibold">{data.resume.conversions}</p>
    </article>
    <article class="ui-carte">
      <p class="text-sm text-encre-douce">{t.kpiRevenu}</p>
      <p class="text-2xl font-semibold">
        {formaterEuros(data.resume.revenuCentimes, data.langue)}
      </p>
    </article>
  </section>

  <section class="ui-carte space-y-4">
    <div>
      <h2 class="text-lg font-semibold">{t.configuration}</h2>
      <p class="mt-1 text-sm text-encre-douce">
        {t.configurationAide}
      </p>
    </div>
    <form method="POST" action="?/enregistrer" class="space-y-6">
      <label class="flex min-h-11 min-w-11 items-center gap-3">
        <input
          type="checkbox"
          name="actif"
          value="1"
          checked={data.configuration.actif}
        />
        <span class="font-medium">{t.actif}</span>
      </label>

      <fieldset class="space-y-4">
        <legend class="font-semibold">{t.mesure}</legend>
        <div class="grid gap-4 sm:grid-cols-2">
          <label class="space-y-2">
            <span class="ui-label">Google Analytics 4</span>
            <input
              class="ui-champ"
              name="ga4Id"
              placeholder="G-XXXXXXXXXX"
              value={data.configuration.mesure.ga4Id ?? ""}
            />
          </label>
          <label class="space-y-2">
            <span class="ui-label">Plausible (domaine)</span>
            <input
              class="ui-champ"
              name="plausibleDomain"
              placeholder="sejour.example.fr"
              value={data.configuration.mesure.plausibleDomain ?? ""}
            />
          </label>
          <label class="space-y-2">
            <span class="ui-label">Matomo (URL)</span>
            <input
              class="ui-champ"
              name="matomoUrl"
              placeholder="https://matomo.example.fr"
              value={data.configuration.mesure.matomoUrl ?? ""}
            />
          </label>
          <label class="space-y-2">
            <span class="ui-label">Matomo (site ID)</span>
            <input
              class="ui-champ"
              name="matomoSiteId"
              placeholder="1"
              value={data.configuration.mesure.matomoSiteId ?? ""}
            />
          </label>
        </div>
      </fieldset>

      <fieldset class="space-y-4">
        <legend class="font-semibold">{t.publicite}</legend>
        <p class="text-sm text-encre-douce">
          {t.publiciteAide}
        </p>
        <div class="grid gap-4 sm:grid-cols-3">
          <label class="space-y-2">
            <span class="ui-label">Meta Pixel</span>
            <input
              class="ui-champ"
              name="metaPixelId"
              placeholder="123456789012345"
              value={data.configuration.publicite.metaPixelId ?? ""}
            />
          </label>
          <label class="space-y-2">
            <span class="ui-label">Google Ads</span>
            <input
              class="ui-champ"
              name="googleAdsId"
              placeholder="AW-123456789"
              value={data.configuration.publicite.googleAdsId ?? ""}
            />
          </label>
          <label class="space-y-2">
            <span class="ui-label">TikTok Pixel</span>
            <input
              class="ui-champ"
              name="tiktokPixelId"
              placeholder="ABCDEF123456"
              value={data.configuration.publicite.tiktokPixelId ?? ""}
            />
          </label>
        </div>
      </fieldset>

      <button class="ui-bouton" type="submit">{t.enregistrer}</button>
    </form>
  </section>

  <section class="ui-carte space-y-4">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 class="text-lg font-semibold">{t.derniers}</h2>
        <p class="mt-1 text-sm text-encre-douce">
          {t.derniersAide}
        </p>
      </div>
      <ConfirmationAction
        langue={data.langue}
        action="purger"
        cible="purger"
        libelle={t.purger}
        classe="ui-bouton ui-bouton--secondaire ui-bouton--petit"
      />
    </div>
    {#if data.evenements.length === 0}
      <p class="text-sm text-encre-faine">{t.aucun}</p>
    {:else}
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <div role="region" tabindex="0" aria-label={tNav.tableauDefilant}  class="overflow-x-auto">
        <table class="w-full text-start text-sm">
          <thead class="border-b border-bordure text-encre-faine">
            <tr>
              <th class="py-2 pe-4">{t.colDate}</th>
              <th class="py-2 pe-4">{t.colType}</th>
              <th class="py-2 pe-4">{t.colNom}</th>
              <th class="py-2 pe-4">{t.colPage}</th>
              <th class="py-2 pe-4">{t.colCampagne}</th>
              <th class="py-2">{t.colValeur}</th>
            </tr>
          </thead>
          <tbody>
            {#each data.evenements as evenement (evenement.id)}
              <tr class="border-b border-bordure/60">
                <td class="whitespace-nowrap py-2 pe-4">
                  {dateCourte(evenement.creeLe)}
                </td>
                <td class="py-2 pe-4">{evenement.type}</td>
                <td class="py-2 pe-4">{evenement.nom}</td>
                <td class="max-w-48 truncate py-2 pe-4">{evenement.page}</td>
                <td class="py-2 pe-4">
                  {evenement.campagne.campagne ??
                    evenement.campagne.source ??
                    "—"}
                </td>
                <td class="py-2">
                  {evenement.valeurCentimes === null
                    ? "—"
                    : formaterEuros(evenement.valeurCentimes, data.langue)}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  </section>
</main>
