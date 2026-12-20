<script lang="ts">
  import { formaterDate } from "@/lib/i18n/formater";
  import { formaterMessage as tf } from "@/lib/i18n/message";
  import NavSuperAdmin from "@/lib/components/nav-super-admin.svelte";
  import type { ActionData, PageData } from "./$types";

  let { data, form }: { data: PageData; form: ActionData } = $props();
  const langue = $derived(data.langue);
  const t = $derived(data.t);

  const statuts = $derived(data.statuts);

  const date = {
    format: (d: Date) => formaterDate(d, langue, "short"),
  };
</script>

<svelte:head>
  <title>{t.titreMeta}</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-4xl space-y-8 px-6 py-10">
  <header class="space-y-4">
    <NavSuperAdmin actif="espaces" libelles={data.tNav} />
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
  {:else if form?.ok && form.espace}
    <section class="ui-alerte ui-alerte--succes space-y-1" role="status">
      <p class="font-medium">
        {tf(t.espaceCree, {
          nom: form.espace.nom,
          slug: form.espace.slug,
        })}
      </p>
      <p class="text-sm">
        {tf(t.compteAdmin, {
          email: form.espace.adminEmail,
          code: form.espace.logementCode,
        })}
      </p>
    </section>
  {/if}

  <section class="ui-carte space-y-4" aria-labelledby="creer-titre">
    <h2 id="creer-titre" class="text-lg font-semibold">{t.nouvelEspace}</h2>
    <form method="POST" action="?/creer" class="grid gap-4 sm:grid-cols-2">
      <label class="ui-champ-groupe">
        <span class="ui-label">{t.slug}</span>
        <input
          class="ui-champ"
          name="slug"
          required
          maxlength="40"
          pattern="[a-z0-9](?:[a-z0-9-]&#123;1,38&#125;[a-z0-9])?"
          defaultValue={form?.valeurs?.slug ?? ""}
          placeholder="parc-nord"
        />
        <span class="text-xs text-encre-faine">
          {t.slugAide}
        </span>
      </label>
      <label class="ui-champ-groupe">
        <span class="ui-label">{t.nom}</span>
        <input
          class="ui-champ"
          name="nom"
          required
          minlength="2"
          maxlength="120"
          defaultValue={form?.valeurs?.nom ?? ""}
          placeholder="Parc Nord"
        />
      </label>
      <label class="ui-champ-groupe">
        <span class="ui-label">{t.adminNom}</span>
        <input
          class="ui-champ"
          name="adminNom"
          required
          minlength="2"
          maxlength="120"
          autocomplete="name"
          defaultValue={form?.valeurs?.adminNom ?? ""}
        />
      </label>
      <label class="ui-champ-groupe">
        <span class="ui-label">{t.adminEmail}</span>
        <input
          class="ui-champ"
          type="email"
          name="adminEmail"
          required
          autocomplete="email"
          defaultValue={form?.valeurs?.adminEmail ?? ""}
        />
      </label>
      <label class="ui-champ-groupe">
        <span class="ui-label">{t.adminPassword}</span>
        <input
          class="ui-champ"
          type="password"
          name="adminPassword"
          required
          minlength="12"
          maxlength="128"
          autocomplete="new-password"
        />
        <span class="text-xs text-encre-faine">
          {t.adminPasswordAide}
        </span>
      </label>
      <div class="hidden sm:block"></div>
      <label class="ui-champ-groupe">
        <span class="ui-label">{t.logementCode}</span>
        <input
          class="ui-champ"
          name="logementCode"
          required
          maxlength="32"
          pattern="[a-z0-9](?:[a-z0-9-]&#123;0,30&#125;[a-z0-9])?"
          defaultValue={form?.valeurs?.logementCode ?? ""}
          placeholder="log-1"
        />
        <span class="text-xs text-encre-faine">
          {t.logementCodeAide}
        </span>
      </label>
      <label class="ui-champ-groupe">
        <span class="ui-label">{t.logementNom}</span>
        <input
          class="ui-champ"
          name="logementNom"
          required
          minlength="2"
          maxlength="120"
          defaultValue={form?.valeurs?.logementNom ?? ""}
          placeholder="Santa Severa"
        />
      </label>
      <label class="ui-champ-groupe sm:col-span-2">
        <span class="ui-label">{t.logementAdresse}</span>
        <input
          class="ui-champ"
          name="logementAdresse"
          maxlength="200"
          defaultValue={form?.valeurs?.logementAdresse ?? ""}
        />
      </label>
      <div class="sm:col-span-2">
        <button class="ui-bouton ui-bouton--primaire" type="submit">
          {t.creer}
        </button>
      </div>
    </form>
  </section>

  <section class="space-y-3" aria-labelledby="existants-titre">
    <h2 id="existants-titre" class="text-lg font-semibold">
      {t.existants}
      <span class="ui-badge ms-2">{data.espaces.length}</span>
    </h2>
    {#if data.espaces.length === 0}
      <p class="ui-carte text-sm text-encre-douce">
        {t.aucun}
      </p>
    {:else}
      <ul class="space-y-2">
        {#each data.espaces as espace (espace.id)}
          <li class="ui-carte flex flex-wrap items-center justify-between gap-2">
            <div>
              <p class="font-medium">{espace.nom}</p>
              <p class="text-xs text-encre-faine">
                {tf(t.creeLe, {
                  slug: espace.slug,
                  date: date.format(new Date(espace.createdAt)),
                })}
              </p>
            </div>
            <span
              class="ui-badge"
              class:ui-badge--danger={espace.statut === "suspendu"}
            >
              {statuts[espace.statut] ?? espace.statut}
            </span>
          </li>
        {/each}
      </ul>
    {/if}
  </section>
</main>
