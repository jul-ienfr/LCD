<script lang="ts">
  import { page } from "$app/state";
  import { formaterMessage as tf } from "@/lib/i18n/message";

  const statut = $derived(page.status);
  const requestId = $derived(
    typeof page.error?.requestId === "string" ? page.error.requestId : null,
  );
  // Repli minimal si le layout racine n'a pas pu charger son catalogue.
  const secours = {
    surtitreHote: "{statut}",
    surfaceHote: "LCD",
    titre403: "",
    titre404Hote: "",
    titreActionHote: "",
    expl403: "",
    expl500Hote: "",
    explAutreHote: "",
    reference: "",
    tableauDeBord: "LCD",
    aide: "LCD",
  } as const;
  const t = $derived(page.data.tErreurs ?? secours);
  const surtitre = $derived(
    tf(t.surtitreHote, { statut }, page.data.langue ?? "fr"),
  );
</script>

<svelte:head>
  <title>{statut} — {t.surfaceHote}</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<main id="contenu" class="mx-auto flex min-h-[60vh] max-w-2xl flex-col justify-center gap-6 px-6 py-16">
  <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">
    {surtitre}
  </p>
  <h1 class="text-3xl font-semibold tracking-tight">
    {#if statut === 403}
      {t.titre403}
    {:else if statut === 404}
      {t.titre404Hote}
    {:else}
      {t.titreActionHote}
    {/if}
  </h1>
  <p class="text-encre-douce">
    {#if statut === 403}
      {t.expl403}
    {:else if statut >= 500}
      {t.expl500Hote}
    {:else}
      {page.error?.message ?? t.explAutreHote}
    {/if}
  </p>
  {#if requestId}
    <p class="rounded-carte border border-bordure bg-surface px-4 py-3 text-sm">
      {t.reference} <code>{requestId}</code>
    </p>
  {/if}
  <div class="flex flex-wrap gap-3">
    <a class="ui-bouton ui-bouton--primaire" href="/hote">{t.tableauDeBord}</a>
    <a class="ui-bouton ui-bouton--secondaire" href="/aide">{t.aide}</a>
  </div>
</main>
