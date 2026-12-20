<script lang="ts">
  import type { ActionData, PageData } from "./$types";

  let { data, form }: { data: PageData; form: ActionData } = $props();
  const t = $derived(data.t);
  const apercu = $derived(
    form && "brouillon" in form && form.brouillon ? form : null,
  );
  const sourceLibelle = (code: string) =>
    (t.sources as Record<string, string>)[code] ?? code;
  const champLibelle = (code: string) =>
    (t.champs as Record<string, string>)[code] ?? code;
  const equipementLibelle = (code: string) =>
    (t.equipementsLabels as Record<string, string>)[code] ?? code;
</script>

<svelte:head>
  <title>{t.titrePage}</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-3xl space-y-8 px-6 py-12">
  <header class="space-y-2">
    <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">
      {t.surtitre}
    </p>
    <h1 class="text-3xl font-semibold tracking-tight">{t.titre}</h1>
    <p class="text-encre-douce">
      {t.description}
    </p>
    <p class="text-sm">
      <a class="inline-flex min-h-11 items-center underline" href="/hote/import">{t.retourCsv}</a>
      <span class="mx-2 text-encre-faine">·</span>
      <a class="inline-flex min-h-11 items-center underline" href="/hote/onboarding">{t.miseEnRoute}</a>
    </p>
  </header>

  {#if form && "message" in form && form.message}
    <p role="alert" class="ui-alerte ui-alerte--danger">{form.message}</p>
  {/if}

  <section class="ui-carte space-y-4">
    <h2 class="text-lg font-semibold">{t.etape1}</h2>
    <p class="text-sm text-encre-douce">
      {t.etape1Aide}
    </p>
    <form method="POST" action="?/previsualiser" class="space-y-3">
      <label class="ui-champ-groupe">
        <span class="ui-label">{t.lienLabel}</span>
        <input class="ui-champ" name="url" type="url" inputmode="url" placeholder="https://…" />
      </label>
      <label class="ui-champ-groupe">
        <span class="ui-label">{t.texteLabel}</span>
        <textarea class="ui-champ min-h-40" name="contenu" rows="8" placeholder={t.textePlaceholder}></textarea>
      </label>
      <button class="ui-bouton" type="submit">{t.previsualiser}</button>
    </form>
  </section>

  {#if apercu}
    <section class="ui-carte space-y-4" data-apercu-annonce>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-lg font-semibold">{t.etape2}</h2>
        <span class="text-xs uppercase tracking-wide text-encre-faine">
          {t.source.replace("{source}", sourceLibelle(apercu.brouillon.source))}{apercu.repris ? t.brouillonRepris : ""}
        </span>
      </div>

      {#if apercu.brouillon.champsManquants.length > 0}
        <p class="ui-alerte ui-alerte--avertissement text-sm">
          {t.aCompleter.replace(
            "{champs}",
            apercu.brouillon.champsManquants.map(champLibelle).join(", "),
          )}
        </p>
      {/if}

      <dl class="space-y-2 text-sm">
        {#if apercu.brouillon.titre}
          <div><dt class="font-medium">{t.titreLu}</dt><dd class="text-encre-douce">{apercu.brouillon.titre}</dd></div>
        {/if}
        {#if apercu.brouillon.description}
          <div><dt class="font-medium">{t.descriptionLue}</dt><dd class="whitespace-pre-line text-encre-douce">{apercu.brouillon.description}</dd></div>
        {/if}
        {#if apercu.brouillon.equipements.length > 0}
          <div><dt class="font-medium">{t.equipements}</dt><dd class="text-encre-douce">{apercu.brouillon.equipements.map(equipementLibelle).join(" · ")}</dd></div>
        {/if}
        {#if apercu.brouillon.photos.length > 0}
          <div><dt class="font-medium">{t.photos}</dt><dd class="text-encre-douce">{t.photosAide.replace("{n}", String(apercu.brouillon.photos.length))}</dd></div>
        {/if}
      </dl>

      <form method="POST" action="?/confirmer" class="space-y-3 border-t border-bordure pt-4">
        <input type="hidden" name="importId" value={apercu.importId} />
        <h3 class="text-sm font-semibold">{t.etape3}</h3>
        <div class="grid gap-3 sm:grid-cols-2">
          <label class="ui-champ-groupe">
            <span class="ui-label">{t.nom}</span>
            <input class="ui-champ" name="nom" value={apercu.nomDefaut} required minlength="2" maxlength="120" />
          </label>
          <label class="ui-champ-groupe">
            <span class="ui-label">{t.code}</span>
            <input class="ui-champ" name="code" value={apercu.codeDefaut} required pattern="[a-z0-9][a-z0-9-]*" maxlength="32" />
          </label>
          <label class="ui-champ-groupe sm:col-span-2">
            <span class="ui-label">{t.adresse}</span>
            <input class="ui-champ" name="adresse" value={apercu.brouillon.adresse ?? ""} maxlength="300" />
          </label>
        </div>
        <p class="text-sm text-encre-douce">
          {t.creationAide}
        </p>
        <button class="ui-bouton" type="submit">{t.creer}</button>
      </form>
    </section>
  {/if}
</main>
