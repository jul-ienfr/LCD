<script lang="ts">
  import { page } from "$app/state";
  import { formaterMessage as tf } from "@/lib/i18n/message";
  import type { ActionData, PageData } from "./$types";

  let { data, form }: { data: PageData; form: ActionData } = $props();
  const t = $derived(data.t);
  const ok = $derived(page.url.searchParams.get("ok"));
  const deja = $derived(page.url.searchParams.get("deja"));
  const erreur = $derived(
    (form as { erreur?: string } | null)?.erreur ??
      page.url.searchParams.get("erreur"),
  );
  const notes = $derived(
    (data.existant?.notes ?? {}) as Record<string, number>,
  );
  const noteMoyenne = $derived(data.existant?.moyenne?.toFixed(1) ?? "");
</script>

<svelte:head>
  <title>{t.titreMeta}</title>
  <meta name="robots" content="noindex, nofollow" />
</svelte:head>

<main id="contenu" class="mx-auto max-w-2xl space-y-8 px-6 py-12">
  {#if data.indisponible}
    <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">LCD Parc</p>
    <h1 class="text-2xl font-semibold tracking-tight">{t.lienIndisponible}</h1>
    <p class="text-encre-douce">
      {data.indisponible === "invalide" ? t.lienInvalide : t.sejourIndisponible}
    </p>
    <a class="ui-lien-action text-sm" href="/">{t.retourAccueil}</a>
  {:else if data.reservation}
    <header class="space-y-2">
      <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">{t.surtitre}</p>
      <h1 class="text-3xl font-semibold tracking-tight">{data.logementNom ?? t.votreSejour}</h1>
      <p class="text-encre-douce">
        {tf(t.sejourResume, {
          debut: data.reservation.debut,
          fin: data.reservation.fin,
          voyageurs: data.reservation.voyageurs,
        }, data.langue)}
      </p>
    </header>

    {#if ok}<p class="ui-alerte ui-alerte--succes" role="status">{t.merci}</p>{/if}
    {#if deja}<p class="ui-alerte" role="status">{t.dejaRepondu}</p>{/if}
    {#if erreur}
      <p class="ui-alerte ui-alerte--danger" role="alert">
        {erreur === "inattendu"
          ? t.erreurInattendue
          : erreur === "invalide"
            ? t.erreurValidation
            : erreur}
      </p>
    {/if}

    {#if data.existant}
      <section class="ui-carte space-y-4">
        <h2 class="text-lg font-semibold">{t.vosReponses}</h2>
        <p class="text-sm text-encre-douce">
          {tf(t.moyenne, { note: noteMoyenne }, data.langue)}
          <span aria-label={tf(t.noteSur, { note: noteMoyenne }, data.langue)}>
            {"★".repeat(Math.round(data.existant.moyenne ?? 0))}<span class="text-encre-faine">{"★".repeat(5 - Math.round(data.existant.moyenne ?? 0))}</span>
          </span>
        </p>
        <dl class="grid gap-3 sm:grid-cols-2">
          {#each data.criteres as critere (critere.id)}
            <div class="flex items-center justify-between rounded-controle border border-bordure p-3 text-sm">
              <dt>{critere.label}</dt>
              <dd class="font-medium">{notes[critere.id]} / 5</dd>
            </div>
          {/each}
        </dl>
        {#if data.existant.commentaire}
          <p class="whitespace-pre-line rounded-controle border border-bordure bg-surface2 p-3 text-sm">{data.existant.commentaire}</p>
        {/if}
      </section>
    {:else}
      <form method="POST" class="ui-carte space-y-4">
        <input type="hidden" name="token" value={data.token} />
        <input type="hidden" name="ref" value={data.ref} />
        <p class="text-sm text-encre-douce">{t.consigne}</p>
        {#each data.criteres as critere (critere.id)}
          <label class="ui-champ-groupe">
            <span class="ui-label">{critere.label}</span>
            <select class="ui-champ" name={`note-${critere.id}`} required>
              <option value="5">{t.note5}</option>
              <option value="4">{t.note4}</option>
              <option value="3">{t.note3}</option>
              <option value="2">{t.note2}</option>
              <option value="1">{t.note1}</option>
            </select>
          </label>
        {/each}
        <label class="ui-champ-groupe">
          <span class="ui-label">{t.commentaire}</span>
          <textarea class="ui-champ" name="commentaire" rows="4" maxlength="1000"></textarea>
        </label>
        <button class="ui-bouton ui-bouton--primaire" type="submit">{t.envoyer}</button>
      </form>
    {/if}
  {/if}
</main>
