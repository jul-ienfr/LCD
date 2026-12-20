<script lang="ts">
  import type { ActionData, PageData } from "./$types";
  import { formaterEuros } from "@/lib/format";

  let { data, form }: { data: PageData; form: ActionData } = $props();
  const t = $derived(data.t);
</script>

<svelte:head>
  <title>{t.feEntTitre} — LCD Parc</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-4xl space-y-8 px-6 py-10">
  <header class="space-y-2">
    <a class="ui-lien-action text-sm" href="/hote/factures">{t.retourAuxFactures}</a>
    <h1 class="text-3xl font-semibold tracking-tight">{t.feEntTitre}</h1>
  </header>

  {#if form?.message}
    <p
      class={form.ok ? "ui-alerte ui-alerte--ok" : "ui-alerte ui-alerte--danger"}
      role={form.ok ? "status" : "alert"}
    >
      {form.message}
    </p>
  {/if}

  <section class="ui-carte space-y-4">
    <form method="POST" action="?/importer" enctype="multipart/form-data" class="space-y-4">
      <label class="ui-label block space-y-1">
        <span>{t.feEntImporter}</span>
        <input
          class="ui-champ"
          type="file"
          name="fichier"
          accept=".xml,text/xml,application/xml"
          required
        />
      </label>
      <button class="ui-bouton ui-bouton--primaire" type="submit">
        {t.feEntImporter}
      </button>
    </form>
  </section>

  <section class="space-y-3">
    {#if data.entrantes.length === 0}
      <p class="ui-carte border-dashed text-encre-douce">{t.feEntAucune}</p>
    {:else}
      <ul class="space-y-4">
        {#each data.entrantes as entrante (entrante.id)}
          <li class="ui-carte space-y-3">
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p class="font-medium">{entrante.fournisseurNom}</p>
                <p class="text-sm text-encre-douce">
                  {t.numero} {entrante.numero} · {t.dateEmission} {entrante.dateEmission} · {t.feFormat} {entrante.format}
                </p>
              </div>
              <div class="text-end">
                <p class="font-semibold">{formaterEuros(entrante.montantTtcCentimes)}</p>
                <p class="text-sm text-encre-douce">
                  {entrante.statut === "rapprochee" ? t.feEntRapprochee : t.feEntARapprocher}
                </p>
              </div>
            </div>
            {#if entrante.statut !== "rapprochee"}
              {#if entrante.candidats.length === 0}
                <p class="text-sm text-encre-douce">{t.feEntAucuneDepense}</p>
              {:else}
                <form method="POST" action="?/rapprocher" class="flex flex-wrap items-end gap-3">
                  <input type="hidden" name="entranteId" value={entrante.id} />
                  <label class="ui-label space-y-1">
                    <span>{t.feEntDepense}</span>
                    <select class="ui-champ" name="depenseId" required>
                      {#each entrante.candidats as candidat (candidat.id)}
                        <option value={candidat.id}>
                          {candidat.dateDepense} · {candidat.libelle} · {formaterEuros(candidat.montantCentimes)}
                        </option>
                      {/each}
                    </select>
                  </label>
                  <button class="ui-bouton ui-bouton--secondaire ui-bouton--petit" type="submit">
                    {t.feEntRapprocher}
                  </button>
                </form>
              {/if}
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
  </section>
</main>
