<script lang="ts">
  import { page } from "$app/state";
  import { formaterMessage as tf } from "@/lib/i18n/message";

  const statut = $derived(page.status);
  const requestId = $derived(
    typeof page.error?.requestId === "string" ? page.error.requestId : null,
  );
  // Repli minimal si le layout racine n'a pas pu charger son catalogue :
  // l'ecran d'erreur doit rester rendable, sans texte en dur.
  const secours = {
    surtitre: "{statut}",
    titre404: "",
    titre500: "",
    titreAutre: "",
    expl404: "",
    expl500: "",
    reference: "",
    retourAccueil: "LCD",
    aide: "LCD",
  } as const;
  const t = $derived(page.data.tErreurs ?? secours);
  const surtitre = $derived(
    tf(t.surtitre, { statut }, page.data.langue ?? "fr"),
  );
</script>

<svelte:head>
  <title>{statut} — LCD</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<main id="contenu" class="mx-auto flex min-h-screen max-w-2xl flex-col justify-center gap-6 px-6 py-16">
  <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">
    {surtitre}
  </p>
  <h1 class="text-3xl font-semibold tracking-tight">
    {#if statut === 404}
      {t.titre404}
    {:else if statut >= 500}
      {t.titre500}
    {:else}
      {page.error?.message ?? t.titreAutre}
    {/if}
  </h1>
  <p class="text-encre-douce">
    {#if statut === 404}
      {t.expl404}
    {:else if statut >= 500}
      {t.expl500}
    {:else}
      {page.error?.message ?? ""}
    {/if}
  </p>
  {#if requestId}
    <p class="rounded-carte border border-bordure bg-surface px-4 py-3 text-sm">
      {t.reference} <code>{requestId}</code>
    </p>
  {/if}
  <div class="flex flex-wrap gap-3">
    <a class="ui-bouton ui-bouton--primaire" href="/">{t.retourAccueil}</a>
    <a class="ui-bouton ui-bouton--secondaire" href="/aide">{t.aide}</a>
  </div>
</main>
