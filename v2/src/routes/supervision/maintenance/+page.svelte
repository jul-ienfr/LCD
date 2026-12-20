<script lang="ts">
  import { formaterDateHeure } from "@/lib/i18n/formater";
  import { formaterMessage as tf } from "@/lib/i18n/message";
  import NavSuperAdmin from "@/lib/components/nav-super-admin.svelte";
  import type { ActionData, PageData } from "./$types";

  let { data, form }: { data: PageData; form: ActionData } = $props();
  const langue = $derived(data.langue);
  const t = $derived(data.t);

  const dateHeure = {
    format: (d: Date) => formaterDateHeure(d, langue, "short"),
  };
</script>

<svelte:head>
  <title>{t.titreMeta}</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-4xl space-y-8 px-6 py-10">
  <header class="space-y-4">
    <NavSuperAdmin actif="maintenance" libelles={data.tNav} />
    <div class="ui-entete space-y-2">
      <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">
        {t.surtitre}
      </p>
      <h1 class="text-3xl font-semibold tracking-tight">{t.titre}</h1>
      <p class="text-encre-douce">
        {t.intro}
      </p>
    </div>
  </header>

  {#if form?.erreur}
    <p class="ui-alerte ui-alerte--danger" role="alert">{form.erreur}</p>
  {:else if form?.ok}
    <p class="ui-alerte ui-alerte--succes" role="status">
      {form.actif ? t.activee : t.desactivee}
    </p>
  {/if}

  {#if data.etat.actif}
    <section class="ui-carte space-y-4" aria-labelledby="etat-titre">
      <h2 id="etat-titre" class="text-lg font-semibold">
        <span class="ui-badge ui-badge--danger">{t.etatActive}</span>
      </h2>
      <p class="text-sm text-encre-douce">
        {tf(t.depuisLe, {
          date: data.etat.debutLe
            ? dateHeure.format(new Date(data.etat.debutLe))
            : "—",
        })}
        {#if data.etat.par}
          · {tf(t.par, { par: data.etat.par })}
        {/if}
      </p>
      {#if data.etat.message}
        <p class="rounded-carte border border-bordure bg-surface px-4 py-3 text-sm">
          {data.etat.message}
        </p>
      {/if}
      <form method="POST" action="?/desactiver">
        <button class="ui-bouton ui-bouton--primaire" type="submit">
          {t.rouvrir}
        </button>
      </form>
    </section>
  {:else}
    <section class="ui-carte space-y-4" aria-labelledby="activer-titre">
      <h2 id="activer-titre" class="text-lg font-semibold">
        {t.activerTitre}
      </h2>
      <p class="text-sm text-encre-douce">
        {t.activerIntro}
      </p>
      <form method="POST" action="?/activer" class="space-y-4">
        <label class="ui-champ-groupe">
          <span class="ui-label">{t.messageLabel}</span>
          <textarea
            class="ui-champ"
            name="message"
            rows="3"
            maxlength="500"
            placeholder={t.messagePlaceholder}
          ></textarea>
        </label>
        {#if data.confirmer}
          <p class="ui-alerte ui-alerte--attention" role="alert">
            {t.confirmerAlerte}
          </p>
        {/if}
        <label class="flex items-start gap-3 rounded-carte border border-bordure p-3">
          <input type="checkbox" name="confirmation" value="oui" class="mt-1" />
          <span class="text-sm">
            {t.confirmation}
          </span>
        </label>
        <button class="ui-bouton ui-bouton--danger" type="submit">
          {t.activer}
        </button>
      </form>
    </section>
  {/if}

  <section class="space-y-3" aria-labelledby="regles-titre">
    <h2 id="regles-titre" class="text-lg font-semibold">
      {t.reglesTitre}
    </h2>
    <ul class="ui-carte space-y-2 text-sm text-encre-douce">
      <li>{t.regle1}</li>
      <li>{t.regle2}</li>
      <li>{t.regle3}</li>
    </ul>
  </section>
</main>
