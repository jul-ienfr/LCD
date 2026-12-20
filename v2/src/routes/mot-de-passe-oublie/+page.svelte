<script lang="ts">
  import { formaterMessage as tf } from "@/lib/i18n/message";
  import type { ActionData, PageData } from "./$types";

  let { data, form }: { data: PageData; form: ActionData } = $props();
  const t = $derived(data.t);
</script>

<svelte:head>
  <title>{tf(t.motDePasseOublieTitreMeta, { nom: data.apparence.identite.nom })}</title>
</svelte:head>

<main id="contenu" class="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-8 px-6 py-12">
  <header class="space-y-2">
    <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">{t.motDePasseOublieSurtitre}</p>
    <h1 class="text-3xl font-semibold tracking-tight">{t.motDePasseOublieTitre}</h1>
    <p class="text-encre-douce">{t.motDePasseOublieIntro}</p>
  </header>

  {#if form?.message}
    <p class:ui-alerte--danger={!form.ok} class:ui-alerte--succes={form.ok} class="ui-alerte" role={form.ok ? "status" : "alert"}>{form.message}</p>
  {/if}

  <form method="POST" class="ui-carte space-y-4">
    <label class="ui-champ-groupe"><span class="ui-label">{t.email}</span><input class="ui-champ" type="email" name="email" autocomplete="username" required /></label>
    <button class="ui-bouton ui-bouton--primaire w-full" type="submit">{t.envoyerLien}</button>
    <a class="flex min-h-11 items-center justify-center text-center text-sm ui-lien" href="/login">{t.retourConnexion}</a>
  </form>
</main>
