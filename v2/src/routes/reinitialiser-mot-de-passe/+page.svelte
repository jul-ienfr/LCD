<script lang="ts">
  import { formaterMessage as tf } from "@/lib/i18n/message";
  import type { ActionData, PageData } from "./$types";

  let { data, form }: { data: PageData; form: ActionData } = $props();
  const t = $derived(data.t);
</script>

<svelte:head>
  <title>{tf(t.reinitialiserTitreMeta, { nom: data.apparence.identite.nom })}</title>
</svelte:head>

<main id="contenu" class="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-8 px-6 py-12">
  <header class="space-y-2">
    <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">{t.reinitialiserSurtitre}</p>
    <h1 class="text-3xl font-semibold tracking-tight">{t.reinitialiserTitre}</h1>
    <p class="text-encre-douce">{t.reinitialiserIntro}</p>
  </header>

  {#if form?.message}<p class="ui-alerte ui-alerte--danger" role="alert">{form.message}</p>{/if}

  {#if !data.token}
    <p role="status" class="ui-alerte ui-alerte--alerte">{t.lienIncomplet}</p>
    <a class="ui-bouton ui-bouton--primaire w-full" href="/mot-de-passe-oublie">{t.demanderLien}</a>
  {:else}
    <form method="POST" class="ui-carte space-y-4">
      <input type="hidden" name="token" value={data.token} />
      <label class="ui-champ-groupe"><span class="ui-label">{t.nouveauMotDePasse}</span><input class="ui-champ" type="password" name="password" autocomplete="new-password" minlength="12" required /></label>
      <label class="ui-champ-groupe"><span class="ui-label">{t.confirmation}</span><input class="ui-champ" type="password" name="confirmation" autocomplete="new-password" minlength="12" required /></label>
      <button class="ui-bouton ui-bouton--primaire w-full" type="submit">{t.changerMotDePasse}</button>
    </form>
  {/if}
</main>
