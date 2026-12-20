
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
    if (erreur === "introuvable") return t.avisIntrouvable;
    if (erreur === "saisie") return t.avisErreurSaisie;
    if (erreur === "statut") return t.avisErreurAction;
    return t.erreurInattendue;
  });
</script>

<svelte:head>
  <title>{t.avisTitrePage}</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-5xl space-y-8 px-6 py-12">
  <header class="flex flex-wrap items-end justify-between gap-4">
    <div class="space-y-2">
      <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">
        {t.avisEspace}
      </p>
      <h1 class="text-3xl font-semibold tracking-tight">{t.avisTitre}</h1>
      <p class="text-encre-douce">{tf(t.avisResume, { total: data.total, publies: data.publies, moyenne: data.moyenne === null ? null : String(data.moyenne) }, data.langue)}</p>
      <a class="ui-lien-action text-sm" href="/hote/avis-voyageur">
        {t.avisModeration}
      </a>
    </div>
  </header>

  {#if data.ok}
    <p role="status" class="ui-alerte ui-alerte--ok">{t.avisMaj}</p>
  {/if}
  {#if messageErreur}
    <p class="ui-alerte ui-alerte--danger" role="alert">{messageErreur}</p>
  {/if}

  {#if data.parSource.length > 0}
    <p class="text-sm text-encre-douce">
      {#each data.parSource as entree (entree.source)}
        <span class="me-3">{entree.libelle} : {entree.moyenne ?? "—"}/5 ({entree.nombre})</span>
      {/each}
    </p>
  {/if}

  <section class="ui-carte space-y-3">
    <div>
      <h2 class="text-lg font-semibold">{t.avisImporterTitre}</h2>
      <p class="text-sm text-encre-douce">
        {t.avisImporterAide}
      </p>
    </div>
    <form method="POST" action="?/importer" class="grid gap-3 sm:grid-cols-3">
      <label class="space-y-2">
        <span class="ui-label">{t.logement}</span>
        <select class="ui-champ" name="logementId" required>
          {#each data.logements as logement (logement.id)}
            <option value={logement.id}>{logement.nom}</option>
          {/each}
        </select>
      </label>
      <label class="space-y-2">
        <span class="ui-label">{t.avisPlateforme}</span>
        <select class="ui-champ" name="source" required>
          {#each data.sources as source (source.code)}
            <option value={source.code}>{source.libelle}</option>
          {/each}
        </select>
      </label>
      <label class="space-y-2">
        <span class="ui-label">{t.avisIdentifiant}</span>
        <input class="ui-champ" name="externalId" maxlength="120" required />
      </label>
      <label class="space-y-2">
        <span class="ui-label">{t.avisNomVoyageur}</span>
        <input class="ui-champ" name="nom" maxlength="80" required />
      </label>
      <label class="space-y-2">
        <span class="ui-label">{t.avisNoteLabel}</span>
        <input class="ui-champ" name="note" type="number" min="1" max="5" step="1" required />
      </label>
      <label class="space-y-2">
        <span class="ui-label">{t.avisDateAvis}</span>
        <input class="ui-champ" name="dateExterne" type="date" />
      </label>
      <label class="space-y-2 sm:col-span-3">
        <span class="ui-label">{t.avisCommentaire}</span>
        <textarea class="ui-champ" name="commentaire" rows="3" maxlength="1200"></textarea>
      </label>
      <div class="sm:col-span-3">
        <button class="ui-bouton ui-bouton--secondaire" type="submit">{t.avisImporter}</button>
      </div>
    </form>
  </section>

  {#if data.avis.length === 0}
    <p class="rounded-2xl border border-dashed border-bordure p-6 text-encre-douce">
      {t.aucunAvis}
    </p>
  {:else}
    <ul class="space-y-3">
      {#each data.avis as avis (avis.id)}
        <li class="ui-carte">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p class="font-medium">{avis.nom} · {avis.logement}</p>
              <p class="text-sm" aria-label={tf(t.noteSur, { note: avis.note }, data.langue)}>
                {"★".repeat(avis.note)}<span class="text-encre-faine"
                  >{"★".repeat(5 - avis.note)}</span
                >
              </p>
              <p class="mt-1 text-xs text-encre-faine">
                {avis.date} · {avis.sourceLibelle} · {t.statuts[avis.statut]}
              </p>
            </div>
            <form method="POST" action="?/moderer">
              <input name="id" type="hidden" value={avis.id} />
              <input
                name="statut"
                type="hidden"
                value={avis.statut === "publie" ? "masque" : "publie"}
              />
              <button class="ui-bouton ui-bouton--secondaire ui-bouton--petit" type="submit">
                {avis.statut === "publie" ? t.masquer : t.publier}
              </button>
            </form>
          </div>
          {#if avis.commentaire}
            <p class="mt-3 whitespace-pre-line text-sm text-encre-douce">
              {avis.commentaire}
            </p>
          {/if}
          {#if avis.reponse}
            <div class="mt-3 rounded-xl border border-bordure bg-surface-2 p-3">
              <p class="text-xs font-semibold uppercase tracking-wide text-encre-faine">{t.avisReponseHote}</p>
              <p class="mt-1 whitespace-pre-line text-sm text-encre-douce">{avis.reponse}</p>
            </div>
          {:else}
            <form method="POST" action="?/repondre" class="mt-3 flex flex-wrap items-end gap-2">
              <input name="id" type="hidden" value={avis.id} />
              <label class="min-w-0 flex-1 space-y-1">
                <span class="ui-label">{t.avisRepondrePubliquement}</span>
                <input class="ui-champ" name="reponse" maxlength="1000" required />
              </label>
              <button class="ui-bouton ui-bouton--secondaire ui-bouton--petit" type="submit">{t.avisRepondre}</button>
            </form>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
</main>
