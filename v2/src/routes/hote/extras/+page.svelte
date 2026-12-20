
  <script lang="ts">
  import { formaterMessage as tf } from "@/lib/i18n/message";
  
  import type { ActionData, PageData } from "./$types";

  let { data, form }: { data: PageData; form: ActionData } = $props();
  const erreur = $derived(
    (form as { erreur?: string } | null)?.erreur ?? data.erreur,
  );
  const t = $derived(data.t);
</script>

<svelte:head>
  <title>{t.titrePage}</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-5xl space-y-8 px-6 py-12">
  <header class="space-y-2">
    <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">
      {t.surtitre}
    </p>
    <h1 class="text-3xl font-semibold tracking-tight">{t.titre}</h1>
    <p class="text-encre-douce">
      {tf(t.resume, { extras: data.pagination.totalExtras, commandes: data.pagination.totalCommandes }, data.langue)}
    </p>
  </header>

  {#if data.ok === "cree" && data.okNom}
    <p role="status" class="ui-alerte ui-alerte--ok">{tf(t.okCree, { nom: data.okNom }, data.langue)}</p>
  {:else if data.ok}
    <p role="status" class="ui-alerte ui-alerte--ok">{t.okEnregistre}</p>
  {/if}
  {#if erreur}
    <p class="ui-alerte ui-alerte--danger" role="alert">
      {erreur === "code-existant"
        ? t.erreurCodeExistant
        : erreur === "prix"
          ? t.erreurPrix
          : erreur}
    </p>
  {/if}

  <section class="ui-carte space-y-5">
    <div class="space-y-1">
      <h2 class="text-lg font-semibold">{t.creerTitre}</h2>
      <p class="text-sm text-encre-douce">{t.creerAide}</p>
    </div>

    <form method="POST" action="?/creer" class="space-y-4">
      <div class="grid gap-4 sm:grid-cols-2">
        <label class="space-y-2">
          <span class="ui-label">{t.code}</span>
          <input class="ui-champ font-mono" name="code" placeholder="petit-dej" required />
        </label>
        <label class="space-y-2">
          <span class="ui-label">{t.nom}</span>
          <input class="ui-champ" name="nom" placeholder={t.petitDejeuner} required />
        </label>
        <label class="space-y-2">
          <span class="ui-label">{t.prix}</span>
          <input class="ui-champ" inputmode="decimal" name="prixEuros" placeholder="12" required />
        </label>
        <label class="space-y-2">
          <span class="ui-label">{t.logementFacultatif}</span>
          <select class="ui-champ" name="logementId">
            <option value="">{t.tousLesLogements}</option>
            {#each data.logements as logement (logement.id)}
              <option value={logement.id}>{logement.nom} ({logement.code})</option>
            {/each}
          </select>
        </label>
      </div>
      <label class="block space-y-2">
        <span class="ui-label">{t.descriptionFacultatif}</span>
        <textarea class="ui-champ min-h-20" name="description"></textarea>
      </label>
      <button class="ui-bouton ui-bouton--primaire" type="submit">{t.creer}</button>
    </form>
  </section>

  <section class="space-y-3">
    <h2 class="text-lg font-semibold">{t.catalogue}</h2>
    {#if data.extras.length === 0}
      <p class="rounded-2xl border border-dashed border-bordure p-6 text-encre-douce">
        {t.aucunExtra}
      </p>
    {:else}
      <ul class="divide-y divide-bordure rounded-2xl border border-bordure bg-surface">        {#each data.extras as extra (extra.id)}
          <li class="flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p class="font-medium">
                {extra.nom}
                <span class="font-mono text-xs text-encre-faine">{extra.code}</span>
              </p>
              {#if extra.description}
                <p class="text-sm text-encre-douce">{extra.description}</p>
              {/if}
              <p class="text-xs text-encre-faine">{extra.logement ?? t.tousLesLogements}</p>
            </div>
            <div class="text-end">
              <p class="font-medium">{extra.prix}</p>
              <p class="text-xs text-encre-faine">{extra.actif ? t.actif : t.inactif}</p>
            </div>
          </li>
        {/each}
      </ul>
    {/if}
  </section>

  <section class="space-y-3">
    <h2 class="text-lg font-semibold">{t.commandes}</h2>
    {#if data.commandes.length === 0}
      <p class="rounded-2xl border border-dashed border-bordure p-6 text-encre-douce">
        {t.aucuneCommande}
      </p>
    {:else}
      <ul class="divide-y divide-bordure rounded-2xl border border-bordure bg-surface">
        {#each data.commandes as commande (commande.id)}
          <li class="space-y-2 p-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p class="font-medium">{commande.extra} × {commande.quantite}</p>
              <span class="ui-badge">{t.statuts[commande.statut] ?? commande.statut}</span>
            </div>
            <p class="text-sm text-encre-douce">
              {commande.ref} · {commande.reservation} · {commande.total}
            </p>
            {#if commande.transitions.length > 0}
              <div class="flex flex-wrap gap-2">
                {#each commande.transitions as statut (statut)}
                  <form method="POST" action="?/statut">
                    <input name="commandeId" type="hidden" value={commande.id} />
                    <input name="statut" type="hidden" value={statut} />
                    <button class="ui-bouton ui-bouton--secondaire ui-bouton--petit" type="submit">
                      {t.statuts[statut] ?? statut}
                    </button>
                  </form>
                {/each}
              </div>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
  </section>

  {#if data.pagination.pages > 1}
    <nav
      aria-label={t.paginationExtras}
      class="flex flex-wrap items-center gap-3 text-sm"
    >
      {#if data.pagination.lienPrecedent}
        <a
          class="ui-bouton ui-bouton--secondaire ui-bouton--petit"
          href={data.pagination.lienPrecedent}
          rel="prev">{t.precedent}</a
        >
      {/if}
      <span class="text-encre-faine">
        {tf(t.pageSur, { page: data.pagination.page, pages: data.pagination.pages }, data.langue)}
        {tf(
          t.paginationCompte,
          {
            extras: data.pagination.totalExtras,
            commandes: data.pagination.totalCommandes,
          },
          data.langue,
        )}
      </span>
      {#if data.pagination.lienSuivant}
        <a
          class="ui-bouton ui-bouton--secondaire ui-bouton--petit"
          href={data.pagination.lienSuivant}
          rel="next">{t.suivant}</a
        >
      {/if}
    </nav>
  {/if}
</main>
