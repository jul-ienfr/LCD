<script lang="ts">
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
  const t = $derived(data.t);
</script>

<svelte:head>
  <title>{t.titreMeta}</title>
</svelte:head>

<main id="contenu" class="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-4 px-6 py-16">
  <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">
    {t.surtitre}
  </p>
  <h1 class="text-3xl font-semibold tracking-tight">
    {t.titre}
  </h1>
  <p class="text-encre-douce">
    {t.texte}
  </p>
  <div class="flex flex-wrap gap-4 text-sm">
    <a class="ui-lien-action" href="/voyageur">{t.ouvrirSejour}</a>
    <a class="ui-lien-action" href="/">{t.retourAccueil}</a>
  </div>
</main>
