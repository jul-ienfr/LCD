<script lang="ts">
  import { formaterMessage as tf } from "@/lib/i18n/message";
  import type { ActionData, PageData } from "./$types";

  let {
    data,
    form,
  }: {
    data: PageData;
    form: ActionData;
  } = $props();
  const tNav = $derived(data.tNav);
  const t = $derived(data.t);
  const langue = $derived(data.langue);

  function messageAction(valeur: { code?: string; message?: string } | null): string {
    if (!valeur) return "";
    if (valeur.code && valeur.code !== "metier") {
      return (t as unknown as Record<string, string>)[valeur.code] ?? valeur.message ?? "";
    }
    return valeur.message ?? "";
  }
</script>

<svelte:head>
  <title>{t.titrePage}</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-4xl space-y-8 px-6 py-12">
  <header class="flex flex-wrap items-end justify-between gap-4">
    <div class="space-y-2">
      <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">{t.surtitre}</p>
      <h1 class="text-3xl font-semibold tracking-tight">{t.titre}</h1>
      <p class="text-encre-douce">{data.nom}</p>
    </div>
    <div class="flex flex-wrap items-center gap-3">
      <a class="ui-lien-action text-sm" href="/proprio">{t.retourReleve}</a>
      <form method="POST" action="/logout"><button class="ui-bouton ui-bouton--fantome ui-bouton--petit" type="submit">{t.quitter}</button></form>
    </div>
  </header>

  {#if data.ok === "litige"}
    <p role="status" class="ui-alerte">{t.litigeEnregistre}</p>
  {/if}
  {#if form?.code}
    <p role="alert" class="ui-alerte ui-alerte--alerte">{messageAction(form)}</p>
  {/if}

  {#if data.releves.length === 0}
    <p role="status" class="ui-alerte">{t.aucunReleve}</p>
  {:else}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <section tabindex="0" aria-label={tNav.tableauDefilant}  class="overflow-x-auto rounded-carte border border-bordure bg-surface">
      <table class="w-full min-w-[900px] border-collapse text-sm">
        <thead>
          <tr class="border-b border-bordure bg-fond text-start">
            <th class="p-3">{t.colPeriode}</th>
            {#if !data.estProprietaire}<th class="p-3">{t.colProprietaire}</th>{/if}
            <th class="p-3 text-end">{t.colCa}</th>
            <th class="p-3 text-end">{t.colCommission}</th>
            <th class="p-3 text-end">{t.colCharges}</th>
            <th class="p-3 text-end">{t.colNet}</th>
            <th class="p-3">{t.colGenereLe}</th>
            <th class="p-3">{t.colContestation}</th>
            <th class="p-3"></th>
          </tr>
        </thead>
        <tbody>
          {#each data.releves as releve (releve.id)}
            <tr class="border-b border-bordure last:border-0">
              <td class="p-3">
                <span class="font-medium">{releve.periodeLabel}</span>
                <span class="ms-2 text-xs text-encre-faine">{releve.periode}</span>
              </td>
              {#if !data.estProprietaire}<td class="p-3">{releve.proprietaireNom}</td>{/if}
              <td class="p-3 text-end">{releve.ca}</td>
              <td class="p-3 text-end">{releve.commission}</td>
              <td class="p-3 text-end">{releve.charges}</td>
              <td class="p-3 text-end font-semibold {releve.netNegatif ? 'text-danger' : ''}">{releve.net}</td>
              <td class="p-3 text-encre-douce">{releve.genereLe}</td>
              <td class="p-3">
                {#if releve.litige}
                  <span class="font-medium">{releve.litige.statutLabel}</span>
                  <span class="block text-xs text-encre-faine">{releve.litige.motif}</span>
                  {#if releve.litige.resolution}
                    <span class="block text-xs text-encre-douce">{releve.litige.resolution}</span>
                  {/if}
                {:else if data.estProprietaire}
                  <details>
                    <summary class="cursor-pointer text-sm ui-lien-action">{t.contester}</summary>
                    <form method="POST" action="?/contester" class="mt-2 space-y-2">
                      <input type="hidden" name="releveId" value={releve.id} />
                      <label class="block text-xs">
                        {t.motif}
                        <select class="ui-champ mt-1 py-1" name="motif">
                          {#each data.motifs as motif (motif.id)}
                            <option value={motif.id}>{motif.libelle}</option>
                          {/each}
                        </select>
                      </label>
                      <textarea class="ui-champ py-1" name="description" rows="2" maxlength="1000" required placeholder={t.descriptionPlaceholder}></textarea>
                      <button class="ui-bouton ui-bouton--secondaire ui-bouton--petit" type="submit">{t.envoyer}</button>
                    </form>
                  </details>
                {:else}
                  <span class="text-encre-faine">—</span>
                {/if}
              </td>
              <td class="p-3 text-end">
                <a class="ui-bouton ui-bouton--secondaire ui-bouton--petit" href={`/api/proprio/releves/${releve.id}`}>PDF</a>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </section>
  {/if}
</main>
