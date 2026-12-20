<script lang="ts">
  import NavSuperAdmin from "@/lib/components/nav-super-admin.svelte";
  import { formaterMessage as tf } from "@/lib/i18n/message";
  import type { ActionData, PageData } from "./$types";

  let { data, form }: { data: PageData; form: ActionData } = $props();
  const t = $derived(data.t);
  const erreur = $derived(
    (form as { erreur?: string } | null)?.erreur ?? data.erreur,
  );
</script>

<svelte:head>
  <title>{t.titreMeta}</title>
</svelte:head>

<main id="contenu" class="mx-auto flex w-full max-w-3xl flex-col gap-6 px-6 py-12">
  <NavSuperAdmin actif="voir-comme" libelles={data.tNav} />

  <header class="space-y-2">
    <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">
      {t.surtitre}
    </p>
    <h1 class="text-3xl font-semibold tracking-tight">{t.titre}</h1>
    <p class="text-encre-douce">
      {t.intro}
    </p>
  </header>

  {#if erreur}
    <p class="ui-alerte ui-alerte--danger" role="alert">
      {erreur === "role" ? t.erreurRole : t.erreurEmail}
    </p>
  {/if}

  {#if data.apercu}
    <section role="status" class="ui-alerte ui-alerte--alerte">
      <p>
        {tf(t.apercuEnCours, {
          role: data.apercu.libelle,
          email: data.apercu.email,
          date: data.apercu.expire,
        })}
      </p>
      <form class="mt-4" method="POST" action="/preview/quitter">
        <button class="ui-bouton ui-bouton--secondaire" type="submit">
          {t.quitterApercu}
        </button>
      </form>
    </section>
  {:else}
    <form class="ui-carte space-y-4" method="POST" action="?/demarrer">
      <label class="block space-y-2">
        <span class="ui-label">{t.roleLabel}</span>
        <select class="ui-champ" name="role">
          {#each data.roles as role (role.id)}
            <option value={role.id} selected={role.id === "comptable"}>{role.libelle}</option>
          {/each}
        </select>
      </label>
      <p class="text-xs text-encre-faine">
        {t.rolesExternes}
      </p>
      <button class="ui-bouton ui-bouton--primaire" type="submit">
        {t.demarrer}
      </button>
    </form>
  {/if}

  <div class="flex flex-wrap gap-4 text-sm">
    <a class="ui-lien-action" href="/supervision">{t.retourSupervision}</a>
    <a class="ui-lien-action" href="/journal?action=apercu">{t.journalApercus}</a>
  </div>
</main>
