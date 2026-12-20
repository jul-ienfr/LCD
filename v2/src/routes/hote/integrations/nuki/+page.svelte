<script lang="ts">
  import type { ActionData, PageData } from "./$types";
  import ConfirmationAction from "@/lib/components/ui/confirmation-action.svelte";

  let { data, form }: { data: PageData; form: ActionData } = $props();
  const t = $derived(data.t);
  const erreur = $derived(
    (form as { erreur?: string } | null)?.erreur ?? data.erreur,
  );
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
      <a class="inline-flex min-h-11 items-center underline" href="/hote/integrations">{t.retour}</a>
    </p>
  </header>

  {#if data.ok === "activee"}
    <p role="status" class="ui-alerte ui-alerte--ok">{t.okActivee}</p>
  {:else if data.ok === "desactivee"}
    <p role="status" class="ui-alerte ui-alerte--ok">{t.okDesactivee}</p>
  {/if}
  {#if erreur === "inattendu"}
    <p class="ui-alerte ui-alerte--danger" role="alert">
      {t.erreurInattendue}
    </p>
  {:else if erreur}
    <p class="ui-alerte ui-alerte--danger" role="alert">{erreur}</p>
  {/if}

  <section class="ui-carte space-y-4">
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h2 class="text-lg font-semibold">{t.etat}</h2>
        <p class="mt-1 text-sm text-encre-douce">
          {#if data.configuree}
            {t.configuree}
          {:else}
            {t.nonConfiguree}
          {/if}
        </p>
        {#if data.majLe}
          <p class="mt-1 text-xs text-encre-faine">
            {t.derniereModif.replace("{date}", data.majLe)}
          </p>
        {/if}
      </div>
      <span
        class={data.active
          ? "ui-etiquette border-ok text-ok"
          : "ui-etiquette"}
      >
        {data.active ? t.active : t.inactive}
      </span>
    </div>

    {#if data.active}
      <ConfirmationAction
        action="basculer"
        jeton="desactiver"
        cible="nuki"
        champs={{ actif: "false" }}
        classe="ui-bouton ui-bouton--secondaire"
        langue={data.langue}
        libelle={t.desactiver}
      />
    {:else}
      <form method="POST" action="?/basculer">
        <input name="actif" type="hidden" value="true" />
        <button class="ui-bouton ui-bouton--primaire" type="submit">
          {t.activer}
        </button>
      </form>
    {/if}
  </section>

  <section class="ui-carte space-y-3">
    <h2 class="text-lg font-semibold">{t.miseEnService}</h2>
    <ol class="list-decimal space-y-2 ps-5 text-sm text-encre-douce">
      <li>{t.etape1}</li>
      <li>{t.etape2}</li>
      <li>{t.etape3}</li>
    </ol>
    <p class="text-xs text-encre-faine">
      {t.aideCode}
    </p>
  </section>

  <section class="space-y-3">
    <h2 class="text-lg font-semibold">{t.logementsActifs}</h2>
    {#if data.logements.length === 0}
      <p class="rounded-2xl border border-dashed border-bordure p-6 text-encre-douce">
        {t.aucunLogement}
      </p>
    {:else}
      <ul class="divide-y divide-bordure rounded-2xl border border-bordure bg-surface">
        {#each data.logements as logement (logement.id)}
          <li class="flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p class="font-medium">{logement.nom}</p>
              <p class="font-mono text-xs text-encre-faine">{logement.code}</p>
            </div>
            <a
              class="ui-bouton ui-bouton--secondaire ui-bouton--petit"
              href={`/hote/logements/${logement.id}/serrure`}
            >
              {t.codesAcces}
            </a>
          </li>
        {/each}
      </ul>
    {/if}
  </section>
</main>
