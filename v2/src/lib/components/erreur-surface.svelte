<script lang="ts">
  import { page } from "$app/state";

  interface Props {
    /** Nom de la surface affiché en surtitre (« Espace prestataire », …). */
    surface?: string;
    /** Destination du bouton principal (l'accueil de la surface). */
    accueil?: string;
    accueilLibelle?: string;
  }

  let { surface = "LCD", accueil = "/", accueilLibelle }: Props = $props();

  // Repli minimal si le layout racine n'a pas pu charger son catalogue.
  const secours = {
    titre403: "",
    titre404Court: "",
    titre500: "",
    titreAutre: "",
    expl403: "",
    expl404Court: "",
    expl500Court: "",
    explAutreCourt: "",
    reference: "",
    retourAccueil: "LCD",
    aide: "LCD",
    erreur: "",
  } as const;
  const t = $derived(page.data.tErreurs ?? secours);
  const statut = $derived(page.status);
  const requestId = $derived(
    typeof page.error?.requestId === "string" ? page.error.requestId : null,
  );

  const titre = $derived(
    statut === 403
      ? t.titre403
      : statut === 404
        ? t.titre404Court
        : statut >= 500
          ? t.titre500
          : (page.error?.message ?? t.titreAutre),
  );

  const explication = $derived(
    statut === 403
      ? t.expl403
      : statut === 404
        ? t.expl404Court
        : statut >= 500
          ? t.expl500Court
          : t.explAutreCourt,
  );
</script>

<svelte:head>
  <title>{statut} — {surface}</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<main
  id="contenu"
  class="mx-auto flex min-h-[60vh] max-w-2xl flex-col justify-center gap-6 px-6 py-16"
>
  <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">
    {surface} · {t.erreur} {statut}
  </p>
  <h1 class="text-3xl font-semibold tracking-tight">{titre}</h1>
  <p class="text-encre-douce">{explication}</p>
  {#if requestId}
    <p class="rounded-carte border border-bordure bg-surface px-4 py-3 text-sm">
      {t.reference} <code>{requestId}</code>
    </p>
  {/if}
  <div class="flex flex-wrap gap-3">
    <a class="ui-bouton ui-bouton--primaire" href={accueil}>{accueilLibelle ?? t.retourAccueil}</a>
    <a class="ui-bouton ui-bouton--secondaire" href="/aide">{t.aide}</a>
  </div>
</main>
