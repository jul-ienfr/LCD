<script lang="ts">
  import PageEntete from "@/lib/components/ui/page-entete.svelte";
  import ConfirmationAction from "@/lib/components/ui/confirmation-action.svelte";
  import { traductionsNavigation } from "@/lib/i18n-nav";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
  const t = $derived(data.t);
  const tNav = $derived(traductionsNavigation(data.langue));
  const erreur = $derived(data.erreur);
</script>

<svelte:head>
  <title>{t.titrePage}</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-6xl space-y-8 px-6 py-12">
  <PageEntete surtitre={t.espace} titre={t.titre} description={t.description} />

  {#if data.ok === "enregistre"}
    <p role="status" class="ui-alerte ui-alerte--ok">{t.okEnregistre}</p>
  {:else if data.ok === "supprime"}
    <p role="status" class="ui-alerte ui-alerte--ok">{t.okSupprime}</p>
  {/if}
  {#if erreur}
    <p class="ui-alerte ui-alerte--danger" role="alert">
      {erreur === "inattendu" ? t.erreur : erreur}
    </p>
  {/if}

  <section class="ui-carte space-y-4">
    <h2 class="text-lg font-semibold">{t.formulaireTitre}</h2>
    <form
      class="space-y-3"
      method="POST"
      action="?/creer"
      enctype="multipart/form-data"
    >
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label class="space-y-2">
          <span class="ui-label">{t.date}</span>
          <input class="ui-champ" type="date" name="dateDepense" required />
        </label>
        <label class="space-y-2">
          <span class="ui-label">{t.libelle}</span>
          <input class="ui-champ" name="libelle" maxlength="160" required />
        </label>
        <label class="space-y-2">
          <span class="ui-label">{t.montant}</span>
          <input
            class="ui-champ"
            type="number"
            name="montant"
            min="0.01"
            step="0.01"
            required
          />
        </label>
        <label class="space-y-2">
          <span class="ui-label">{t.categorie}</span>
          <select class="ui-champ" name="categorie" required>
            {#each data.categories as categorie (categorie.id)}
              <option value={categorie.id}>{categorie.libelle}</option>
            {/each}
          </select>
        </label>
        <label class="space-y-2">
          <span class="ui-label">{t.imputation}</span>
          <select class="ui-champ" name="imputation" required>
            {#each data.imputations as imputation (imputation.id)}
              <option value={imputation.id}>{imputation.libelle}</option>
            {/each}
          </select>
        </label>
        <label class="space-y-2">
          <span class="ui-label">{t.justificatif}</span>
          <input
            class="ui-champ"
            type="file"
            name="justificatif"
            accept="application/pdf,image/jpeg,image/png,image/webp"
          />
          <span class="text-xs text-encre-faine">{t.justificatifAide}</span>
        </label>
        <label class="space-y-2">
          <span class="ui-label">{t.logement}</span>
          <select class="ui-champ" name="logementId">
            <option value="">—</option>
            {#each data.logements as logement (logement.id)}
              <option value={logement.id}>{logement.nom}</option>
            {/each}
          </select>
        </label>
        <label class="space-y-2">
          <span class="ui-label">{t.proprietaire}</span>
          <select class="ui-champ" name="proprietaireId">
            <option value="">—</option>
            {#each data.proprietaires as proprietaire (proprietaire.id)}
              <option value={proprietaire.id}>{proprietaire.nom}</option>
            {/each}
          </select>
        </label>
        <label class="space-y-2">
          <span class="ui-label">{t.note}</span>
          <input class="ui-champ" name="note" maxlength="500" />
        </label>
      </div>
      <button class="ui-bouton ui-bouton--primaire" type="submit">
        {t.enregistrer}
      </button>
    </form>
  </section>

  <section class="space-y-3">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <h2 class="text-lg font-semibold">{t.listeTitre}</h2>
      <form class="flex flex-wrap items-end gap-2" method="GET">
        <input type="hidden" name="mois" value={data.mois} />
        <label class="space-y-1 text-sm">
          <span class="ui-label">{t.du}</span>
          <input class="ui-champ" type="date" name="du" value={data.du} />
        </label>
        <label class="space-y-1 text-sm">
          <span class="ui-label">{t.au}</span>
          <input class="ui-champ" type="date" name="au" value={data.au} />
        </label>
        <button class="ui-bouton ui-bouton--secondaire" type="submit">
          {t.filtrer}
        </button>
      </form>
    </div>

    {#if data.depenses.length === 0}
      <p class="rounded-2xl border border-dashed border-bordure p-6 text-encre-douce">
        {t.aucune}
      </p>
    {:else}
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <div
        role="region"
        tabindex="0"
        aria-label={tNav.tableauDefilant}
        class="overflow-x-auto rounded-2xl border border-bordure bg-surface"
      >
        <table class="ui-tableau min-w-[720px]">
          <thead>
            <tr>
              <th>{t.colDate}</th>
              <th>{t.colLibelle}</th>
              <th>{t.colCategorie}</th>
              <th>{t.colImputation}</th>
              <th>{t.colMontant}</th>
              <th>{t.colJustificatif}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {#each data.depenses as depense (depense.id)}
              <tr>
                <td>{depense.date}</td>
                <td>{depense.libelle}</td>
                <td>{depense.categorie}</td>
                <td>
                  {depense.imputation}
                  {#if depense.imputationCible}
                    · {depense.imputationCible}
                  {/if}
                </td>
                <td>{depense.montant}</td>
                <td>
                  {#if depense.justificatifNom}
                    <span class="text-xs">{depense.justificatifNom}</span>
                  {:else}
                    <span class="text-xs text-encre-faine">—</span>
                  {/if}
                </td>
                <td>
                  <ConfirmationAction
                    langue={data.langue}
                    action="supprimer"
                    cible={depense.id}
                    libelle={t.supprimer}
                    champs={{ id: depense.id }}
                    retour={`/hote/depenses?mois=${data.mois}`}
                  />
                </td>
              </tr>
            {/each}
          </tbody>
          <tfoot>
            <tr>
              <td colspan="4" class="font-semibold">{t.total}</td>
              <td class="font-semibold">{data.total}</td>
              <td colspan="2"></td>
            </tr>
          </tfoot>
        </table>
      </div>
    {/if}
  </section>
</main>
