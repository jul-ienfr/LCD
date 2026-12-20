<script lang="ts">
  import { formaterMessage as tf } from "@/lib/i18n/message";
  import type { ActionData, PageData } from "./$types";

  let { data, form }: { data: PageData; form: ActionData } = $props();
  const erreur = $derived(
    (form as { erreur?: string } | null)?.erreur ?? data.erreur,
  );
  const t = $derived(data.t);
  const messageErreur = $derived.by(() => {
    if (!erreur) return null;
    if (erreur === "introuvable") return t.erreurIntrouvable;
    if (erreur === "saisie") return t.erreurSaisie;
    if (erreur === "action") return t.erreurAction;
    return t.erreurInattendue;
  });
  const libellesAction = $derived<Record<string, string>>({
    publier: t.okPublie,
    masquer: t.okMasque,
    repondre: t.okReponse,
  });
</script>

<svelte:head>
  <title>{t.titrePage}</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-4xl space-y-8 px-6 py-12">
  <header class="flex flex-wrap items-end justify-between gap-4">
    <div class="space-y-2">
      <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">
        {t.surtitre}
      </p>
      <h1 class="text-3xl font-semibold tracking-tight">{t.titre}</h1>
      <p class="text-encre-douce">
        {t.description}
      </p>
    </div>
    <a class="ui-lien-action text-sm" href="/hote">{t.retour}</a>
  </header>

  <nav class="flex flex-wrap gap-2" aria-label={t.filtrerStatut}>
    <a
      class="ui-bouton ui-bouton--petit {data.statut === '' ? 'ui-bouton--primaire' : 'ui-bouton--secondaire'}"
      href="/hote/avis-voyageur"
      aria-current={data.statut === "" ? "page" : undefined}
    >
      {t.tous}
    </a>
    {#each data.statuts as statut (statut)}
      <a
        class="ui-bouton ui-bouton--petit {data.statut === statut ? 'ui-bouton--primaire' : 'ui-bouton--secondaire'}"
        href="/hote/avis-voyageur?statut={statut}"
        aria-current={data.statut === statut ? "page" : undefined}
      >
        {data.libellesStatut[statut]}
      </a>
    {/each}
  </nav>

  {#if data.ok}
    <p class="ui-alerte ui-alerte--ok" role="status">
      {libellesAction[data.ok] ?? t.okMisAJour}
    </p>
  {/if}
  {#if messageErreur}
    <p class="ui-alerte ui-alerte--danger" role="alert">{messageErreur}</p>
  {/if}

  {#if data.avis.length === 0}
    <section class="ui-carte py-8 text-center text-encre-douce">
      {data.statut
        ? tf(t.aucunStatut, { statut: data.libellesStatut[data.statut] }, data.langue)
        : t.aucun}
    </section>
  {:else}
    <div class="space-y-4">
      {#each data.avis as avis (avis.id)}
        <section class="ui-carte space-y-4">
          <div class="flex flex-wrap items-start justify-between gap-4">
            <div class="space-y-1">
              <h2 class="text-lg font-semibold">
                {avis.logement}
                <span class="ms-2 text-sm font-normal text-encre-faine">{avis.ref}</span>
              </h2>
              <p class="text-sm text-encre-douce">
                {tf(t.inviteLe, { date: avis.inviteLe }, data.langue)}
                {#if avis.recuLe}{tf(t.recuLe, { date: avis.recuLe }, data.langue)}{/if}
                {#if avis.publieLe}{tf(t.publieLe, { date: avis.publieLe }, data.langue)}{/if}
              </p>
            </div>
            <div class="text-end">
              {#if avis.note}
                <p class="text-lg" aria-label={tf(t.noteSur, { note: avis.note }, data.langue)}>
                  {"★".repeat(avis.note)}<span class="text-encre-faine"
                    >{"★".repeat(5 - avis.note)}</span
                  >
                </p>
              {/if}
              <p class="text-sm text-encre-faine">{data.libellesStatut[avis.statut]}</p>
            </div>
          </div>

          {#if avis.commentaire}
            <p class="rounded bg-fond/50 p-3 text-sm text-encre-douce">
              {avis.commentaire}
            </p>
          {/if}

          {#if avis.reponseHote}
            <p class="rounded bg-surface2 p-3 text-sm text-encre-douce">
              <strong>{t.reponseHote}</strong> {avis.reponseHote}
            </p>
          {/if}

          {#if avis.statut === "recu"}
            <form method="POST" action="?/moderer" class="border-t border-bordure pt-4">
              <input type="hidden" name="id" value={avis.id} />
              <button
                class="ui-bouton ui-bouton--primaire ui-bouton--petit"
                type="submit"
                name="action"
                value="publier"
              >
                {t.publier}
              </button>
            </form>
          {/if}

          {#if avis.statut === "publie"}
            <div class="grid gap-4 border-t border-bordure pt-4 sm:grid-cols-2">
              <form method="POST" action="?/moderer" class="space-y-2">
                <input type="hidden" name="id" value={avis.id} />
                <label class="ui-champ-groupe">
                  <span class="ui-label">{t.repondrePubliquement}</span>
                  <textarea
                    class="ui-champ min-h-20"
                    name="reponse"
                    maxlength="2000"
                    required
                  ></textarea>
                </label>
                <button
                  class="ui-bouton ui-bouton--secondaire ui-bouton--petit"
                  type="submit"
                  name="action"
                  value="repondre"
                >
                  {t.enregistrerReponse}
                </button>
              </form>

              <form method="POST" action="?/moderer" class="space-y-2">
                <input type="hidden" name="id" value={avis.id} />
                <label class="ui-champ-groupe">
                  <span class="ui-label">{t.masquerLabel}</span>
                  <input
                    class="ui-champ"
                    name="motif"
                    minlength="10"
                    maxlength="2000"
                    required
                  />
                </label>
                <button
                  class="ui-bouton ui-bouton--danger ui-bouton--petit"
                  type="submit"
                  name="action"
                  value="masquer"
                >
                  {t.masquer}
                </button>
              </form>
            </div>
          {/if}
        </section>
      {/each}
    </div>
  {/if}

  <a class="ui-lien-action text-sm" href="/hote">{t.retourBas}</a>
</main>
