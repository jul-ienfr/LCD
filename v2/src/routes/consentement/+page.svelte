<script lang="ts">
  import { page } from "$app/state";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
  const t = $derived(data.t);
  const retour = $derived(page.url.searchParams.get("retour") ?? "/");
</script>

<svelte:head>
  <title>{t.titre} — LCD</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<main id="contenu" class="mx-auto max-w-2xl px-4 py-12">
  <p class="text-sm text-encre-douce"><a class="ui-lien-action" href={retour}>{t.retour}</a></p>
  <h1 class="mt-4 text-2xl font-semibold">{t.titre}</h1>
  <p class="mt-3 text-encre-douce">
    {t.intro}
  </p>

  <form method="POST" action="?/enregistrer" class="mt-8 space-y-5">
    <input type="hidden" name="retour" value={retour} />
    <div class="grid gap-3 sm:grid-cols-2">
      <button class="ui-bouton ui-bouton--secondaire" type="submit" formaction="?/refus">
        {t.toutRefuser}
      </button>
      <button class="ui-bouton ui-bouton--secondaire" type="submit" formaction="?/tout">
        {t.toutAccepter}
      </button>
    </div>
    <label class="flex min-h-11 min-w-11 items-start gap-3 rounded-xl border border-bordure p-4">
      <input
        type="checkbox"
        name="mesure"
        value="1"
        checked={data.consentement?.mesure ?? false}
        class="mt-1"
      />
      <span>
        <strong>{t.mesureTitre}</strong>
        <span class="block text-sm text-encre-douce">
          {t.mesureTexte}
        </span>
      </span>
    </label>
    <label class="flex min-h-11 min-w-11 items-start gap-3 rounded-xl border border-bordure p-4">
      <input
        type="checkbox"
        name="publicite"
        value="1"
        checked={data.consentement?.publicite ?? false}
        class="mt-1"
      />
      <span>
        <strong>{t.publiciteTitre}</strong>
        <span class="block text-sm text-encre-douce">
          {t.publiciteTexte}
        </span>
      </span>
    </label>
    <div class="flex flex-wrap gap-3">
      <button class="ui-bouton" type="submit">{t.enregistrer}</button>
      <a class="ui-bouton ui-bouton--secondaire" href={retour}>{t.annuler}</a>
    </div>
  </form>

  <p class="mt-8 text-sm text-encre-faine">
    {t.pied}
  </p>
</main>