<script lang="ts">
  import type { ActionData, PageData } from "./$types";
  import ConfirmationAction from "@/lib/components/ui/confirmation-action.svelte";

  let { data, form }: { data: PageData; form: ActionData } = $props();
  const t = $derived(data.t);
</script>

<svelte:head>
  <title>{t.titrePage}</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-5xl space-y-8 px-6 py-12">
  <header class="space-y-2">
    <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">
      {t.surtitre}
    </p>
    <h1 class="text-3xl font-semibold tracking-tight">{t.titre}</h1>
    <p class="text-encre-douce">
      {t.description}
    </p>
    <p class="text-sm">
      <a class="inline-flex min-h-11 items-center underline" href="/hote/integrations">{t.retour}</a>
      ·
      <a class="inline-flex min-h-11 items-center underline" href="/developpeurs">{t.guideDev}</a>
      ·
      <a class="inline-flex min-h-11 items-center underline" href="/api/v1/openapi">{t.docOpenapi}</a>
    </p>
  </header>

  {#if data.ok === "revoquee"}
    <p role="status" class="ui-alerte ui-alerte--ok">{t.okRevoquee}</p>
  {/if}
  {#if data.erreur === "inattendu"}
    <p class="ui-alerte ui-alerte--danger" role="alert">
      {t.erreurInattendue}
    </p>
  {/if}

  {#if form?.cleClair}
    <section class="ui-carte space-y-3 border-2 border-encre" data-cle-creee>
      <h2 class="text-lg font-semibold">{t.cleCreee.replace("{nom}", form.nom ?? "")}</h2>
      <p class="text-sm text-encre-douce">
        {t.copierMaintenant}
      </p>
      <p class="break-all rounded-xl bg-surface-2 p-3 font-mono text-sm" data-cle-clair>
        {form.cleClair}
      </p>
      <p class="text-xs text-encre-faine">
        {t.entete}
      </p>
    </section>
  {/if}

  {#if form?.erreur}
    <p class="ui-alerte ui-alerte--danger" role="alert">{form.erreur}</p>
  {/if}

  <section class="ui-carte space-y-4">
    <div>
      <h2 class="text-lg font-semibold">{t.creerTitre}</h2>
      <p class="mt-1 text-sm text-encre-douce">
        {t.creerAide}
      </p>
    </div>

    <form class="space-y-4" method="POST" action="?/creer">
      <div class="grid gap-4 sm:grid-cols-2">
        <label class="space-y-2">
          <span class="ui-label">{t.nom}</span>
          <input
            class="ui-champ"
            maxlength="80"
            minlength="2"
            name="nom"
            placeholder={t.nomPlaceholder}
            required
          />
        </label>
        <label class="space-y-2">
          <span class="ui-label">{t.expiration}</span>
          <select class="ui-champ" name="expiration">
            <option value="">{t.sansExpiration}</option>
            <option value="30">{t.jours30}</option>
            <option value="90">{t.jours90}</option>
            <option value="365">{t.an1}</option>
          </select>
        </label>
      </div>

      <fieldset class="space-y-2">
        <legend class="text-sm font-medium">{t.scopes}</legend>
        <div class="grid gap-2 sm:grid-cols-2">
          {#each data.scopes as scope (scope.id)}
            <label class="flex min-h-11 min-w-11 items-center gap-2 rounded-xl border border-bordure p-3 text-sm">
              <input name="scopes" type="checkbox" value={scope.id} />
              <span>{scope.libelle}</span>
              <code class="ms-auto text-xs text-encre-faine">{scope.id}</code>
            </label>
          {/each}
        </div>
      </fieldset>

      <button class="ui-bouton ui-bouton--primaire" type="submit">
        {t.generer}
      </button>
    </form>
  </section>

  <section class="space-y-3">
    <h2 class="text-lg font-semibold">{t.existantes.replace("{n}", String(data.cles.length))}</h2>
    {#if data.cles.length === 0}
      <p class="rounded-2xl border border-dashed border-bordure p-6 text-encre-douce">
        {t.aucune}
      </p>
    {:else}
      <ul class="divide-y divide-bordure rounded-2xl border border-bordure bg-surface">
        {#each data.cles as cle (cle.id)}
          <li class="p-4" data-cle={cle.id}>
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div class="min-w-0 space-y-1">
                <p class="font-medium">
                  {cle.nom}
                  <span class="ms-2 font-mono text-xs text-encre-faine">{cle.prefixe}…</span>
                </p>
                <p class="text-xs text-encre-faine">{cle.scopes.join(" · ")}</p>
                <p class="text-xs text-encre-faine">
                  {t.creeeLe.replace("{date}", cle.creeLe)}
                  {#if cle.dernierUsageLe}{t.dernierAppel.replace("{date}", cle.dernierUsageLe)}{/if}
                  {#if cle.expireLe}{t.expireLe.replace("{date}", cle.expireLe)}{/if}
                </p>
                {#if cle.revoqueLe}
                  <p class="text-xs font-medium text-danger">{t.revoqueeLe.replace("{date}", cle.revoqueLe)}</p>
                {:else if !cle.utilisable}
                  <p class="text-xs font-medium text-danger">{t.expiree}</p>
                {:else}
                  <p class="text-xs font-medium text-ok">{t.active}</p>
                {/if}
              </div>
              {#if cle.utilisable}
                <ConfirmationAction
                  langue={data.langue}
                  action="revoquer"
                  cible={cle.id}
                  libelle={t.revoquer}
                  champs={{ cleId: cle.id }}
                />
              {/if}
            </div>
          </li>
        {/each}
      </ul>
    {/if}
  </section>
</main>
