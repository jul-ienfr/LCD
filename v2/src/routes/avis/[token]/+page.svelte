<script lang="ts">
  import type { ActionData, PageData } from "./$types";
  import { formaterMessage } from "@/lib/i18n/message";

  let { data, form }: { data: PageData; form: ActionData } = $props();
  const notes = [5, 4, 3, 2, 1];
  const t = $derived(data.t);
  const erreur = $derived(
    (form as { erreur?: string } | null)?.erreur ?? data.erreur,
  );
  const tf = (modele: string, valeurs: Record<string, string | number>) =>
    formaterMessage(modele, valeurs, data.langue);
</script>

<svelte:head>
  <title>{t.avis} — LCD</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-xl space-y-8 px-6 py-12">
  {#if data.indisponible}
    <section class="ui-carte space-y-3 text-center">
      <h1 class="text-2xl font-semibold tracking-tight">{data.titreIndisponible}</h1>
      <p class="text-encre-douce">
        {data.indisponible === "invalide"
          ? t.lienInvalide
          : t.avisReservationInvalide}
      </p>
    </section>
  {:else}
    <header class="space-y-2">
      <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">
        {t.votreSejour}
      </p>
      <h1 class="text-3xl font-semibold tracking-tight">
        {t.avis}{data.logementNom ? ` · ${data.logementNom}` : ""}
      </h1>
      <p class="text-encre-douce">
        {t.avisTexte}
      </p>
    </header>

    {#if data.ok}
      <p class="ui-alerte ui-alerte--ok" role="status">
        {t.avisOk}
      </p>
    {/if}
    {#if erreur}
      <p class="ui-alerte ui-alerte--danger" role="alert">
        {erreur === "avis" ? t.avisErreur : erreur}
      </p>
    {/if}

    {#if data.dejaDepose}
      <section class="ui-carte space-y-3">
        <h2 class="text-lg font-semibold">{t.avisDeja}</h2>
        {#if data.note}
          <p class="font-medium" aria-label={tf(t.avisNoteAria, { note: data.note })}>
            {"★".repeat(data.note)}<span class="text-encre-faine"
              >{"★".repeat(5 - data.note)}</span
            >
          </p>
        {/if}
        {#if data.commentaire}
          <p class="whitespace-pre-line text-sm text-encre-douce">
            {data.commentaire}
          </p>
        {/if}
      </section>
    {:else}
      <form method="POST" action="?/deposer" class="ui-carte space-y-4">
        <label class="ui-champ-groupe">
          <span class="ui-label">{t.avisNote}</span>
          <select class="ui-champ" name="note" required>
            {#each notes as note (note)}
              <option value={note}>{note} / 5</option>
            {/each}
          </select>
        </label>

        <label class="ui-champ-groupe">
          <span class="ui-label">{t.avisCommentaire}</span>
          <textarea
            class="ui-champ min-h-32"
            name="commentaire"
            maxlength="2000"
            placeholder={t.avisPlaceholder}
          ></textarea>
        </label>

        <button class="ui-bouton ui-bouton--primaire" type="submit">
          {t.avisEnvoyer}
        </button>
      </form>
    {/if}
  {/if}
</main>