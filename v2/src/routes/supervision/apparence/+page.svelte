<script lang="ts">
  import { formaterDateHeure } from "@/lib/i18n/formater";
  import { formaterMessage as tf } from "@/lib/i18n/message";
  import NavSuperAdmin from "@/lib/components/nav-super-admin.svelte";
  import type { ActionData, PageData } from "./$types";
  
  

  let { data, form }: { data: PageData; form: ActionData } = $props();
  const langue = $derived(data.langue);

  const tNav = $derived(data.tNav);
  const t = $derived(data.t);
  const statuts = $derived(data.statuts);

  // svelte-ignore state_referenced_locally
  let themeChoisi = $state(data.apparence.themeId);

  const themeActif = $derived(
    data.themes.find((theme) => theme.id === data.apparence.themeId) ??
      data.themes[0],
  );

  const themePublie = $derived(
    data.themes.find((theme) => theme.id === data.publiee.themeId) ??
      data.themes[0],
  );

  const date = {
    format: (d: Date) => formaterDateHeure(d, langue, "short"),
  };

  // T099 : les garde-fous de publication renvoient le détail des blocages
  // (contraste, cible 44 px). Le type d'action n'est pas élargi pour autant :
  // on lit la propriété de façon défensive.
  const problemes = $derived(
    ((form as { problemes?: { type: string; message: string; details: string[] }[] } | null)
      ?.problemes ?? []),
  );
</script>

<svelte:head>
  <title>{t.titreMeta}</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-6xl space-y-8 px-6 py-10">
  <header class="space-y-4">
    <NavSuperAdmin actif="apparence" libelles={data.tNav} />
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div class="ui-entete space-y-2">
        <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">
          {t.surtitre}
        </p>
        <h1 class="text-3xl font-semibold tracking-tight">
          {t.titre}
        </h1>
        <p class="max-w-2xl text-encre-douce">
          {t.intro}
        </p>
      </div>
      <div class="flex flex-wrap gap-2">
        <a
          class="ui-bouton ui-bouton--secondaire"
          href="/supervision/apparence/apercu-composants">{t.apercuComposants}</a
        >
        <form method="POST" action="?/apercu">
          <button class="ui-bouton ui-bouton--secondaire" type="submit">
            {t.previsualiser}
          </button>
        </form>
        {#if data.apercu}
          <form method="POST" action="?/fermer">
            <button class="ui-bouton ui-bouton--fantome" type="submit">
              {t.quitterApercu}
            </button>
          </form>
        {/if}
      </div>
    </div>
  </header>

  {#if form?.message}
    <p
      class={form.ok ? "ui-alerte ui-alerte--ok" : "ui-alerte ui-alerte--danger"}
      role={form.ok ? "status" : "alert"}
    >
      {form.message}
    </p>
    {#if problemes.length}
      <ul class="ui-alerte ui-alerte--danger list-disc space-y-1 ps-6 text-sm" role="alert">
        {#each problemes as probleme, index (index)}
          <li>
            <strong>{probleme.type === "contraste" ? t.typeContraste : t.typeCible}</strong>
            <ul class="mt-1 list-disc space-y-0.5 ps-4 text-xs">
              {#each probleme.details as detail (detail)}
                <li>{detail}</li>
              {/each}
            </ul>
          </li>
        {/each}
      </ul>
    {/if}
  {/if}
  {#if data.apercu}
    <p class="ui-alerte ui-alerte--alerte" role="status">
      {t.apercuActif}
    </p>
  {/if}

  <section class="grid gap-4 md:grid-cols-3">
    <article class="ui-carte ui-kpi">
      <p class="text-xs uppercase tracking-widest text-encre-faine">{t.publie}</p>
      <p class="text-2xl font-extrabold">{themePublie?.nom ?? "—"}</p>
      <p class="text-xs text-encre-douce">
        {#if data.versionPubliee}
          {tf(t.versionPubliee, {
            version: data.versionPubliee.version,
            par: data.versionPubliee.publiePar,
          })}
        {:else}
          {t.aucuneVersion}
        {/if}
      </p>
    </article>
    <article class="ui-carte ui-kpi">
      <p class="text-xs uppercase tracking-widest text-encre-faine">{t.brouillon}</p>
      <p class="text-2xl font-extrabold">
        {data.brouillon ? t.enAttente : t.aucun}
      </p>
      <p class="text-xs text-encre-douce">
        {#if data.brouillon}
          {tf(t.modifiePar, { par: data.brouillon.creePar })}
        {:else}
          {t.formulaireBrouillon}
        {/if}
      </p>
    </article>
    <article class="ui-carte ui-kpi">
      <p class="text-xs uppercase tracking-widest text-encre-faine">{t.accent}</p>
      <p class="flex items-center gap-2 text-sm font-semibold">
        <span
          class="inline-block size-5 rounded-full border border-bordure"
          style={`background:${data.publiee.accent ?? themePublie?.clair.accent ?? "#0e7c6b"}`}
        ></span>
        {data.publiee.accent ?? t.accentTheme}
      </p>
      <p class="text-xs text-encre-douce">{t.contrasteVerifie}</p>
    </article>
  </section>

  <form method="POST" action="?/enregistrer" class="space-y-6">
    <section class="ui-carte space-y-4">
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <h2 class="text-lg font-semibold">{t.etape1}</h2>
        <span class="ui-badge ui-badge--accent">
          {themeActif?.nom ?? "—"}
        </span>
      </div>

      <fieldset class="min-w-0">
        <legend class="sr-only">{t.themesDisponibles}</legend>
        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {#each data.themes as theme (theme.id)}
            <label
              class="ui-carte flex min-h-11 min-w-11 cursor-pointer items-start gap-3 p-3 has-[:checked]:border-accent has-[:checked]:ring-2 has-[:checked]:ring-accent"
            >
              <input
                class="mt-1 size-4 accent-[var(--accent)]"
                type="radio"
                name="themeId"
                value={theme.id}
                bind:group={themeChoisi}
              />
              <span class="min-w-0 space-y-2">
                <span class="flex gap-1" aria-hidden="true">
                  {#each [theme.clair.fond, theme.clair.surface, theme.clair.accent, theme.sombre.fond, theme.sombre.accent] as couleur}
                    <span
                      class="h-6 w-4 rounded-sm border border-bordure"
                      style={`background:${couleur}`}
                    ></span>
                  {/each}
                </span>
                <span class="block text-sm font-semibold">{theme.nom}</span>
                <span class="block text-xs text-encre-faine">{theme.description}</span>
                <span class="block text-[11px] uppercase tracking-widest text-encre-faine">
                  {tf(t.variantes, {
                    nav: theme.variantes.nav,
                    entete: theme.variantes.entete,
                  })}
                </span>
              </span>
            </label>
          {/each}
        </div>
      </fieldset>
    </section>

    <section class="ui-carte space-y-4">
      <h2 class="text-lg font-semibold">{t.etape2}</h2>
      <div class="grid gap-4 md:grid-cols-2">
        <div class="space-y-2 md:col-span-2">
          <label class="flex min-h-11 min-w-11 items-center gap-3 text-sm">
            <input
              type="checkbox"
              name="accentActif"
              defaultChecked={Boolean(data.apparence.accent)}
            />
            <span class="font-medium">{t.accentPersonnalise}</span>
          </label>
          <div class="flex items-center gap-3">
            <input
              class="h-11 w-24 cursor-pointer rounded border border-bordure bg-fond"
              type="color"
              name="accent"
              aria-label={t.couleurAccent}
              defaultValue={data.apparence.accent ?? themeActif?.clair.accent ?? "#0e7c6b"}
            />
            <p class="text-xs text-encre-faine">
              {t.accentVerifie}
            </p>
          </div>
        </div>

        <label class="space-y-2">
          <span class="ui-label">{t.nomMarque}</span>
          <input
            class="ui-champ"
            name="nom"
            maxlength="60"
            defaultValue={data.apparence.identite.nom}
          />
        </label>
        <label class="space-y-2">
          <span class="ui-label">{t.logo}</span>
          <input
            class="ui-champ"
            name="logoUrl"
            defaultValue={data.apparence.identite.logoUrl ?? ""}
            placeholder="/logo.svg"
          />
        </label>
        <label class="space-y-2">
          <span class="ui-label">{t.emailContact}</span>
          <input
            class="ui-champ"
            name="emailContact"
            type="email"
            defaultValue={data.apparence.identite.emailContact ?? ""}
          />
        </label>
        <label class="space-y-2">
          <span class="ui-label">{t.telephoneContact}</span>
          <input
            class="ui-champ"
            name="telephoneContact"
            type="tel"
            defaultValue={data.apparence.identite.telephoneContact ?? ""}
          />
        </label>
        <label class="space-y-2 md:col-span-2">
          <span class="ui-label">{t.adresseContact}</span>
          <input
            class="ui-champ"
            name="adresseContact"
            maxlength="200"
            defaultValue={data.apparence.identite.adresseContact ?? ""}
          />
        </label>
      </div>
      <div class="flex flex-wrap items-center gap-3">
        <button class="ui-bouton ui-bouton--primaire" type="submit">
          {t.enregistrerBrouillon}
        </button>
        <p class="text-xs text-encre-faine">
          {t.aucunChangementPublic}
        </p>
      </div>
    </section>
  </form>

  <section class="ui-carte space-y-4">
    <h2 class="text-lg font-semibold">{t.etape3}</h2>
    {#if data.brouillon}
      <form method="POST" action="?/publier" class="flex flex-wrap items-end gap-3">
        <label class="min-w-64 flex-1 space-y-2">
          <span class="ui-label">{t.motif}</span>
          <input
            class="ui-champ"
            name="motif"
            maxlength="200"
            placeholder={t.motifExemple}
          />
        </label>
        <button class="ui-bouton ui-bouton--primaire" type="submit">
          {t.publierTout}
        </button>
      </form>
      <p class="text-xs text-encre-faine">
        {t.versionArchivee}
      </p>
    {:else}
      <p class="text-sm text-encre-douce">
        {t.enregistrerDAbord}
      </p>
    {/if}
  </section>

  <section class="ui-carte space-y-4">
    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <h2 class="text-lg font-semibold">{t.historique}</h2>
      <p class="text-xs text-encre-faine">
        {t.republierNote}
      </p>
    </div>
    {#if data.versions.length === 0}
      <p class="text-sm text-encre-douce">{t.aucuneVersionEncore}</p>
    {:else}
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <div role="region" tabindex="0" aria-label={tNav.tableauDefilant}  class="overflow-x-auto">
        <table class="ui-tableau">
          <thead>
            <tr>
              <th>{t.colVersion}</th>
              <th>{t.colTheme}</th>
              <th>{t.colStatut}</th>
              <th>{t.colDate}</th>
              <th>{t.colPar}</th>
              <th>{t.colMotif}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {#each data.versions as version (version.id)}
              <tr>
                <td>v{version.version}</td>
                <td>
                  {data.themes.find((theme) => theme.id === version.apparence.themeId)?.nom ??
                    version.apparence.themeId}
                </td>
                <td>
                  <span
                    class={version.statut === "publie"
                      ? "ui-badge ui-badge--ok"
                      : "ui-badge"}
                  >
                    {statuts[version.statut] ?? version.statut}
                  </span>
                </td>
                <td class="text-xs text-encre-faine">
                  {version.publieLe ? date.format(new Date(version.publieLe)) : "—"}
                </td>
                <td class="text-xs">{version.publiePar ?? "—"}</td>
                <td class="max-w-48 truncate text-xs text-encre-faine">
                  {version.motif ?? "—"}
                </td>
                <td>
                  {#if version.statut !== "publie"}
                    <form method="POST" action="?/revenir">
                      <input type="hidden" name="versionId" value={version.id} />
                      <button class="ui-bouton ui-bouton--fantome ui-bouton--petit" type="submit">
                        {t.republier}
                      </button>
                    </form>
                  {:else}
                    <span class="text-xs text-encre-faine">{t.active}</span>
                  {/if}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  </section>
</main>
