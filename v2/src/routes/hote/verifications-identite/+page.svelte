<script lang="ts">
  import Kpi from "@/lib/components/ui/kpi.svelte";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
  const t = $derived(data.t);

  const message = $derived.by(() => {
    if (data.ok === "verifiee") return t.okVerifiee;
    if (data.ok === "refusee") return t.okRefusee;
    if (data.ok === "erreur") return t.erreur;
    return null;
  });
</script>

<svelte:head>
  <title>{t.titrePage}</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-6xl space-y-8 px-6 py-12">
  <header class="space-y-2">
    <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">
      {t.titrePage}
    </p>
    <h1 class="text-3xl font-semibold tracking-tight">{t.titre}</h1>
    <p class="text-encre-douce">{t.description}</p>
    <a class="ui-lien-action inline-flex min-h-11 items-center text-sm" href={data.retour}>
      ← {t.retour}
    </a>
  </header>

  {#if message}
    <p
      class={data.ok === "erreur" ? "ui-alerte ui-alerte--danger" : "ui-alerte ui-alerte--ok"}
      role={data.ok === "erreur" ? "alert" : "status"}
    >{message}</p>
  {/if}

  <section class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label={t.titre}>
    <Kpi libelle={t.kpiTotal} valeur={String(data.comptes.total)} note="" />
    <Kpi libelle={t.kpiVerifiees} valeur={String(data.comptes.verifiees)} note="" />
    <Kpi libelle={t.kpiEnAttente} valeur={String(data.comptes.enAttente)} note="" />
    <Kpi libelle={t.kpiRefusees} valeur={String(data.comptes.refusees)} note="" />
  </section>

  <form class="flex flex-wrap items-end gap-3" method="GET" action="/hote/verifications-identite">
    <label class="space-y-1">
      <span class="ui-label">{t.filtreStatut}</span>
      <select class="ui-champ py-2" name="statut">
        {#each data.statuts as option (option.id)}
          <option value={option.id} selected={option.id === data.statut}>{option.libelle}</option>
        {/each}
      </select>
    </label>
    <input type="hidden" name="du" value={data.du} />
    <input type="hidden" name="au" value={data.au} />
    <button class="ui-bouton ui-bouton--secondaire ui-bouton--petit" type="submit">{t.filtrer}</button>
    <a class="ui-lien-action inline-flex min-h-11 items-center text-sm" href="/hote/verifications-identite">{t.reinitialiser}</a>
  </form>

  {#if data.fiches.length === 0}
    <p class="rounded-2xl border border-dashed border-bordure p-6 text-encre-douce">
      {t.aucun}
    </p>
  {:else}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div
      class="overflow-x-auto rounded-2xl border border-bordure bg-surface"
      role="region"
      tabindex="0"
      aria-label={t.titre}
    >
      <table class="ui-tableau min-w-[900px]">
        <thead>
          <tr>
            <th>{t.colVoyageur}</th>
            <th>{t.colSejour}</th>
            <th>{t.colLogement}</th>
            <th>{t.colStatut}</th>
            <th>{t.colControle}</th>
            <th>{t.colActions}</th>
          </tr>
        </thead>
        <tbody>
          {#each data.fiches as fiche (fiche.id)}
            <tr>
              <td>
                <span class="font-medium">{fiche.voyageur}</span>
                <span class="block text-xs text-encre-faine">{fiche.reservation} · {fiche.clientNom}</span>
              </td>
              <td>{fiche.sejour}</td>
              <td>{fiche.logement}</td>
              <td>
                <span
                  class={fiche.statut === "verifiee"
                    ? "ui-badge ui-badge--ok"
                    : fiche.statut === "refusee"
                      ? "ui-badge ui-badge--danger"
                      : "ui-badge"}
                >{fiche.statutLibelle}</span>
                {#if fiche.motifRefus}
                  <span class="block text-xs text-encre-faine">{fiche.motifRefus}</span>
                {/if}
              </td>
              <td class="text-sm text-encre-douce">
                {fiche.verifieLe ?? "—"}
              </td>
              <td class="space-y-2">
                {#if fiche.statut !== "verifiee"}
                  <form method="POST" action="?/verifier">
                    <input type="hidden" name="ficheId" value={fiche.id} />
                    <input type="hidden" name="du" value={data.du} />
                    <input type="hidden" name="au" value={data.au} />
                    <input type="hidden" name="statut" value={data.statut} />
                    <button class="ui-bouton ui-bouton--secondaire ui-bouton--petit" type="submit">
                      {t.verifier}
                    </button>
                  </form>
                  <details>
                    <summary class="inline-flex min-h-11 min-w-11 cursor-pointer items-center text-sm text-encre-douce">{t.refuser}</summary>
                    <form class="mt-2 space-y-2" method="POST" action="?/refuser">
                      <input type="hidden" name="ficheId" value={fiche.id} />
                      <input type="hidden" name="du" value={data.du} />
                      <input type="hidden" name="au" value={data.au} />
                      <input type="hidden" name="statut" value={data.statut} />
                      <label class="block">
                        <span class="ui-label">{t.motif}</span>
                        <textarea
                          class="ui-champ"
                          name="motifRefus"
                          rows="2"
                          maxlength="240"
                          placeholder={t.motifPlaceholder}
                          required
                        ></textarea>
                      </label>
                      <button class="ui-bouton ui-bouton--danger ui-bouton--petit" type="submit">
                        {t.confirmerRefus}
                      </button>
                    </form>
                  </details>
                {:else}
                  <span class="text-sm text-encre-faine">—</span>
                {/if}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}

  <p class="ui-carte text-sm text-encre-douce">{t.noteAucuneCopie}</p>
  <p class="text-xs text-encre-faine">{t.nonVerifieeAide}</p>
</main>
