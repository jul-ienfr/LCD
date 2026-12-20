<script lang="ts">
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
  const t = $derived(data.t);
</script>

<svelte:head>
  <title>{t.titreMeta}</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-xl space-y-6 px-6 py-16">
  <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">
    {t.surtitre}
  </p>
  <h1 class="text-3xl font-semibold tracking-tight">
    {t.titre}
  </h1>
  <p role="status" class="ui-alerte ui-alerte--alerte">
    <strong>{t.alerteTitre}</strong> — {t.alerteTexte}
  </p>
  <p class="text-encre-douce">
    {t.texte}
  </p>
  <div class="flex flex-wrap gap-3">
    <a class="ui-bouton ui-bouton--primaire" href="/">{t.retourSite}</a>
    <a class="ui-bouton ui-bouton--secondaire" href="/hote">{t.espaceHote}</a>
  </div>
</main>
