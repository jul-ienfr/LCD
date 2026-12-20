<script lang="ts">
  import NavSuperAdmin from "@/lib/components/nav-super-admin.svelte";
  import { formaterMessage as tf } from "@/lib/i18n/message";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
  const t = $derived(data.t);
  const langue = $derived(data.langue);

  const base = $derived(
    data.etat
      ? [
          [t.champsBase.versionPostgres, data.etat.versionBase],
          [t.champsBase.connexionOwner, data.etat.utilisateur],
          [t.champsBase.superutilisateur, data.etat.superutilisateur ? t.oui : t.non],
          [t.champsBase.taille, data.etat.tailleBase],
          [t.champsBase.tablesPubliques, `${data.etat.tables}`],
          [t.champsBase.tablesRls, `${data.etat.tablesRls} / ${data.etat.tables}`],
          [t.champsBase.espaces, `${data.etat.tenants}`],
        ]
      : [],
  );

  const runtime = $derived([
    [t.champsRuntime.versionApp, data.runtime.version],
    [t.champsRuntime.environnement, data.runtime.environnement],
    [t.champsRuntime.urlPublique, data.runtime.url],
    [t.champsRuntime.node, data.runtime.node],
    [t.champsRuntime.plateforme, data.runtime.plateforme],
    [t.champsRuntime.uptime, data.runtime.uptime],
    [t.champsRuntime.deuxFacteurs, data.runtime.deuxFacteurs ? t.oui : t.non],
  ]);
</script>

<svelte:head>
  <title>{t.titrePage}</title>
</svelte:head>

<main id="contenu" class="mx-auto flex w-full max-w-5xl flex-col gap-6 px-6 py-12">
  <NavSuperAdmin actif="/systeme" />

  <header class="space-y-2">
    <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">
      {t.surtitre}
    </p>
    <h1 class="text-3xl font-semibold tracking-tight">{t.titre}</h1>
    <p class="text-encre-douce">
      {t.intro}
    </p>
  </header>

  {#if !data.etat}
    <p role="status" class="ui-alerte ui-alerte--alerte">
      <code>MIGRATION_DATABASE_URL</code> {t.migrationAbsente}
    </p>
  {:else}
    <section class="ui-carte">
      <h2 class="text-lg font-semibold">{t.baseTitre}</h2>
      <dl class="mt-4 grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
        {#each base as [libelle, valeur] (libelle)}
          <div>
            <dt class="text-encre-faine">{libelle}</dt>
            <dd class="font-medium">{valeur}</dd>
          </div>
        {/each}
      </dl>
      {#if data.etat.tablesRls < data.etat.tables}
        <p role="status" class="ui-alerte ui-alerte--alerte mt-4">
          {tf(t.rlsAlerte, { n: data.etat.tables - data.etat.tablesRls }, langue)}
        </p>
      {/if}
    </section>

    <section class="ui-carte">
      <h2 class="text-lg font-semibold">{t.migrationsTitre}</h2>
      <p class="mt-2 text-sm text-encre-douce">
        {tf(t.migrationsResume, { appliquees: data.etat.migrations, attendues: data.attendues }, langue)}{data.etat.derniereMigration ? tf(t.migrationsDerniere, { date: data.etat.derniereMigration }, langue) : ""}{data.derniereAttendue ? tf(t.migrationsJournal, { tag: data.derniereAttendue }, langue) : ""}.
      </p>
      <p class="mt-2 text-sm font-medium {data.etat.migrations === data.attendues ? 'text-accent' : 'text-danger'}">
        {data.etat.migrations === data.attendues
          ? t.schemaAJour
          : t.schemaEcart}
      </p>
    </section>

    <section class="ui-carte">
      <h2 class="text-lg font-semibold">{t.runtimeTitre}</h2>
      <dl class="mt-4 grid gap-4 text-sm sm:grid-cols-2">
        {#each runtime as [libelle, valeur] (libelle)}
          <div>
            <dt class="text-encre-faine">{libelle}</dt>
            <dd class="font-medium">{valeur}</dd>
          </div>
        {/each}
      </dl>
    </section>
  {/if}
</main>
