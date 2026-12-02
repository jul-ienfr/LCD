<script lang="ts">
  import type { ActionData, PageData } from "./$types";
  import { traductionsConfigurationPortable } from "@/lib/i18n-configuration-portable";
  import { traductionsNavigation } from "@/lib/i18n-nav";

  let { data, form }: { data: PageData; form: ActionData } = $props();
  const t = $derived(traductionsConfigurationPortable(data.langue));
  const tNav = $derived(traductionsNavigation(data.langue));

  const ok = $derived(data.ok);
  const crees = $derived(data.crees);
  const modifies = $derived(data.modifies);

  const fichierSource = $derived(
    form && "fichierSource" in form ? form.fichierSource : null,
  );
  const erreurs = $derived(form && "erreurs" in form ? form.erreurs : null);
  const avertissements = $derived(
    form && "avertissements" in form ? form.avertissements : null,
  );
  const apercu = $derived(form && "apercu" in form ? form.apercu : null);
</script>

<svelte:head>
  <title>{t.titrePage}</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-6xl space-y-8 px-6 py-12">
  <header class="space-y-2">
    <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">
      {t.surtitre}
    </p>
    <h1 class="text-3xl font-semibold tracking-tight">{t.titre}</h1>
    <p class="max-w-3xl text-encre-douce">{t.description}</p>
    <p>
      <a class="ui-lien text-sm" href="/hote/reglages-groupe">{t.retour}</a>
    </p>
  </header>

  {#if ok === "applique"}
    <p class="ui-alerte ui-alerte--ok" role="status">
      {t.importApplique(crees, modifies)}
    </p>
  {:else if ok === "rien"}
    <p class="ui-alerte ui-alerte--alerte" role="status">{t.importRien}</p>
  {/if}

  {#if erreurs && erreurs.length > 0}
    <div class="ui-alerte ui-alerte--danger" role="alert">
      <p class="font-semibold">{t.importErreurs}</p>
      <ul class="mt-2 list-disc space-y-1 pl-5 text-sm">
        {#each erreurs as erreur}
          <li>{erreur}</li>
        {/each}
      </ul>
    </div>
  {/if}

  {#if avertissements && avertissements.length > 0}
    <div class="ui-alerte ui-alerte--alerte" role="status">
      <p class="font-semibold">{t.importAvertissements}</p>
      <ul class="mt-2 list-disc space-y-1 pl-5 text-sm">
        {#each avertissements as avertissement}
          <li>{avertissement}</li>
        {/each}
      </ul>
    </div>
  {/if}

  <section class="ui-carte space-y-4">
    <h2 class="text-xl font-semibold">{t.exportTitre}</h2>
    <p class="text-sm text-encre-douce">{t.exportAide}</p>
    <ul class="list-disc space-y-1 pl-5 text-sm text-encre-douce">
      {#each t.exportContient as ligne}
        <li>{ligne}</li>
      {/each}
    </ul>
    <p class="text-xs text-encre-faine">{t.exportExclut}</p>
    <a
      class="ui-bouton ui-bouton--primaire inline-flex min-h-11 items-center"
      href="/api/exports/configuration"
      download
    >
      {t.exportBouton}
    </a>
  </section>

  <section class="ui-carte space-y-4">
    <h2 class="text-xl font-semibold">{t.importTitre}</h2>
    <p class="text-sm text-encre-douce">{t.importAide}</p>
    <form
      method="POST"
      action="?/previsualiser"
      enctype="multipart/form-data"
      class="space-y-4"
    >
      <label class="ui-champ-groupe">
        <span class="ui-label">{t.importFichier}</span>
        <input
          class="ui-champ"
          type="file"
          name="fichier"
          accept="application/json,.json"
          required
        />
        <span class="text-xs text-encre-faine">{t.importLimite}</span>
      </label>
      <button class="ui-bouton ui-bouton--secondaire" type="submit">
        {t.importBouton}
      </button>
    </form>
  </section>

  {#if apercu && fichierSource}
    <section class="space-y-4">
      <h2 class="text-xl font-semibold">{t.importDiffTitre}</h2>
      <p class="text-sm text-encre-douce">
        {t.importSource(fichierSource.slug, fichierSource.exporteLe)}
      </p>
      <p class="text-sm">
        {t.importResume(
          apercu.resume.crees,
          apercu.resume.modifies,
          apercu.resume.inchanges,
        )}
      </p>
      {#if apercu.resume.zonesACreer > 0}
        <p class="text-sm">{t.importZones(apercu.resume.zonesACreer)}</p>
      {/if}
      <p class="text-sm">
        {apercu.resume.fiscal ? t.importFiscalChange : t.importFiscalInchange}
      </p>
      {#if apercu.resume.modules > 0}
        <p class="text-sm">{t.importModules(apercu.resume.modules)}</p>
      {/if}

      {#if apercu.logements.length > 0}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div
          role="region"
          tabindex="0"
          aria-label={tNav.tableauDefilant}
          class="overflow-x-auto rounded-carte border border-bordure bg-surface"
        >
          <table class="w-full min-w-[720px] text-left text-sm">
            <thead
              class="border-b border-bordure text-xs uppercase tracking-wide text-encre-faine"
            >
              <tr>
                <th class="p-3">{t.colLogement}</th>
                <th class="p-3">{t.colAction}</th>
                <th class="p-3">{t.colChamps}</th>
              </tr>
            </thead>
            <tbody>
              {#each apercu.logements as ligne (ligne.code)}
                <tr class="border-b border-bordure last:border-0">
                  <td class="p-3 font-medium">
                    {ligne.nom}
                    <span class="block text-xs text-encre-faine">{ligne.code}</span>
                  </td>
                  <td class="p-3">
                    {#if ligne.action === "creer"}
                      <span class="ui-badge ui-badge--accent">{t.actionCreer}</span>
                    {:else if ligne.action === "modifier"}
                      <span class="ui-badge">{t.actionModifier}</span>
                    {:else}
                      <span class="text-encre-faine">{t.actionInchange}</span>
                    {/if}
                  </td>
                  <td class="p-3 text-xs text-encre-douce">
                    {#if ligne.champs.length === 0}
                      —
                    {:else}
                      {ligne.champs.map((champ) => champ.champ).join(", ")}
                    {/if}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}

      {#if apercu.resume.crees + apercu.resume.modifies + apercu.resume.zonesACreer + (apercu.resume.fiscal ? 1 : 0) + apercu.resume.modules === 0}
        <p class="ui-alerte ui-alerte--alerte" role="status">
          {t.importAucunChangement}
        </p>
      {:else}
        <form method="POST" action="?/appliquer" class="space-y-4">
          <input
            type="hidden"
            name="configuration"
            value={fichierSource.exporte}
          />
          <fieldset class="space-y-2">
            <legend class="text-sm font-semibold">{t.importTitre}</legend>
            <label class="flex min-h-11 items-center gap-3 text-sm">
              <input type="checkbox" name="appliquerFiscal" checked />
              <span>{t.importOptionFiscal}</span>
            </label>
            <label class="flex min-h-11 items-center gap-3 text-sm">
              <input type="checkbox" name="appliquerModules" />
              <span>{t.importOptionModules}</span>
            </label>
            <label class="flex min-h-11 items-center gap-3 text-sm">
              <input type="checkbox" name="appliquerReglages" />
              <span>{t.importOptionReglages}</span>
            </label>
            <label class="flex min-h-11 items-center gap-3 text-sm">
              <input type="checkbox" name="modeStrict" />
              <span>{t.importOptionStrict}</span>
            </label>
          </fieldset>
          <button class="ui-bouton ui-bouton--primaire" type="submit">
            {t.importConfirmer}
          </button>
        </form>
      {/if}
    </section>
  {/if}
</main>