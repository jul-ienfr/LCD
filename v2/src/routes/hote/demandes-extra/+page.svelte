<script lang="ts">
  import { formaterEuros } from "@/lib/i18n/formater";
  import { formaterMessage as tf } from "@/lib/i18n/message";
  import type { ActionData, PageData } from "./$types";

  let { data, form }: { data: PageData; form: ActionData } = $props();

  const erreur = $derived((form as { erreur?: string } | null)?.erreur ?? data.erreur);
  const t = $derived(data.t);

  function formatDateHeure(iso: string | null): string {
    if (!iso) return "—";
    return iso;
  }

  const messageErreur = $derived.by(() => {
    if (!erreur) return null;
    if (erreur === "decision-invalide") return t.erreurDecision;
    if (erreur === "demande-introuvable") return t.erreurIntrouvable;
    if (erreur === "echec-persistance") return t.erreurPersistance;
    if (erreur === "deja-decidee") return t.erreurDejaDecidee;
    if (erreur === "motif-invalide") return t.erreurMotifInvalide;
    return t.erreurInattendue;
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

  <!-- Filtres par statut -->
  <nav class="flex flex-wrap gap-2" aria-label={t.filtrerStatut}>
    <a
      class="ui-bouton ui-bouton--petit {data.statut === '' ? 'ui-bouton--primaire' : 'ui-bouton--secondaire'}"
      href="/hote/demandes-extra"
      aria-current={data.statut === "" ? "page" : undefined}
    >
      {t.toutes}
    </a>
    {#each data.statuts as statut (statut)}
      <a
        class="ui-bouton ui-bouton--petit {data.statut === statut ? 'ui-bouton--primaire' : 'ui-bouton--secondaire'}"
        href="/hote/demandes-extra?statut={statut}"
        aria-current={data.statut === statut ? "page" : undefined}
      >
        {data.libellesStatut[statut]}
      </a>
    {/each}
  </nav>

  <!-- Messages de résultat -->
  {#if data.ok}
    <p class="ui-alerte ui-alerte--ok" role="status">
      {tf(t.okMiseAJour, { statut: data.libellesStatut[data.ok] ?? data.ok }, data.langue)}
    </p>
  {/if}
  {#if messageErreur}
    <p class="ui-alerte ui-alerte--danger" role="alert">
      {messageErreur}
    </p>
  {/if}

  <!-- Liste des demandes -->
  {#if data.demandes.length === 0}
    <section class="ui-carte py-8 text-center text-encre-douce">
      {data.statut
        ? tf(t.aucuneStatut, { statut: data.libellesStatut[data.statut] }, data.langue)
        : t.aucune}
    </section>
  {:else}
    <div class="space-y-4">
      {#each data.demandes as demande (demande.id)}
        <section class="ui-carte space-y-4">
          <div class="flex flex-wrap items-start justify-between gap-4">
            <div class="space-y-1">
              <h2 class="text-lg font-semibold">
                {demande.libelleType}
                <span class="ms-2 text-sm font-normal text-encre-faine">{demande.ref}</span>
              </h2>
              <p class="text-sm text-encre-douce">
                {tf(t.creeeLe, { date: formatDateHeure(demande.creeLe) }, data.langue)}
                {#if demande.decideeLe}
                  {tf(t.decideeLe, { date: formatDateHeure(demande.decideeLe), par: demande.decideePar ?? "" }, data.langue)}
                {/if}
              </p>
            </div>
            <div class="text-end">
              <p class="text-xl font-bold">{formaterEuros(demande.prixCentimes, data.langue)}</p>
              <p class="text-sm text-encre-faine">{data.libellesStatut[demande.statut]}</p>
            </div>
          </div>

          {#if demande.message}
            <p class="rounded bg-fond/50 p-3 text-sm text-encre-douce">
              {demande.message}
            </p>
          {/if}

          {#if demande.motifRefus}
            <p class="rounded bg-danger/10 p-3 text-sm text-danger">
              {tf(t.motifRefus, { motif: demande.motifRefus }, data.langue)}
            </p>
          {/if}

          <!-- Actions de décision (uniquement pour les demandes en attente) -->
          {#if demande.statut === "demande"}
            <form method="POST" action="?/decider" class="flex flex-wrap items-end gap-4 border-t border-bordure pt-4">
              <input type="hidden" name="id" value={demande.id} />

              <label class="ui-champ-groupe flex-1">
                <span class="ui-label">{t.motifLabel}</span>
                <input
                  class="ui-champ"
                  name="motifRefus"
                  placeholder={t.motifPlaceholder}
                  minlength="10"
                />
              </label>

              <!-- Le nom/valeur est porté par le bouton cliqué : un seul
                   `decision` est soumis, sans JavaScript (règle 1). -->
              <div class="flex gap-2">
                <button
                  class="ui-bouton ui-bouton--primaire ui-bouton--petit"
                  type="submit"
                  name="decision"
                  value="validee"
                >
                  {t.valider}
                </button>
                <button
                  class="ui-bouton ui-bouton--danger ui-bouton--petit"
                  type="submit"
                  name="decision"
                  value="refusee"
                >
                  {t.refuser}
                </button>
              </div>
            </form>
          {/if}
        </section>
      {/each}
    </div>
  {/if}

  <a class="ui-lien-action text-sm" href="/hote">{t.retourBas}</a>
</main>
