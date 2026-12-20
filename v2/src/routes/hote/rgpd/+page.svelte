
  <script lang="ts">
  import { formaterMessage as tf } from "@/lib/i18n/message";
  
  import PageEntete from "@/lib/components/ui/page-entete.svelte";
  import type { ActionData, PageData } from "./$types";
  

  let { data, form }: { data: PageData; form: ActionData } = $props();
  const erreur = $derived(
    (form as { erreur?: string } | null)?.erreur ?? data.erreur,
  );
  const t = $derived(data.t);
  const tNav = $derived(data.tNav);
</script>

<svelte:head>
  <title>{t.rTitrePage}</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-6xl space-y-8 px-6 py-12">
  <PageEntete
    surtitre={t.rSurtitre}
    titre={t.rTitre}
    description={t.rDescription}
  />

  {#if data.ok}
    <p role="status" class="ui-alerte ui-alerte--ok">{t.rOk}</p>
  {/if}
  {#if erreur}
    <p class="ui-alerte ui-alerte--danger" role="alert">
      {erreur === "inattendu" ? t.erreurInattendue : erreur}
    </p>
  {/if}

  <section class="ui-carte">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="text-lg font-semibold">{t.rAvancement}</h2>
        <p class="mt-1 text-sm text-encre-douce">
          {tf(t.rResume, { documentes: data.resume.documentes, actifs: data.resume.actifs, pourcentage: data.resume.pourcentage }, data.langue)}
        </p>
      </div>
      <span class={data.resume.complet ? "ui-badge ui-badge--accent" : "ui-badge ui-badge--alerte"}>
        {data.resume.complet ? t.rComplet : t.rACompleter}
      </span>
    </div>
    {#if data.resume.manquants.length > 0}
      <p class="mt-3 text-sm text-alerte">
        {tf(t.rManquants, { liste: data.resume.manquants.join(", ") }, data.langue)}
      </p>
    {/if}
    {#if !data.registre.dpoContact}
      <p class="mt-2 text-sm text-encre-douce">
        {t.rDpoAide}
      </p>
    {/if}
  </section>

  <form class="space-y-6 rounded-2xl border border-bordure bg-surface p-6 shadow-sm" method="POST" action="?/enregistrer">
    <div class="grid gap-3 sm:grid-cols-3">
      <label class="space-y-2">
        <span class="ui-label">{t.dpoNom}</span>
        <input class="ui-champ" name="dpoNom" placeholder="Camille Martin" defaultValue={data.registre.dpoNom} />
      </label>
      <label class="space-y-2">
        <span class="ui-label">{t.dpoContact}</span>
        <input class="ui-champ" name="dpoContact" placeholder="dpo@exemple.fr" defaultValue={data.registre.dpoContact} />
      </label>
      <label class="space-y-2">
        <span class="ui-label">{t.hebergement}</span>
        <input class="ui-champ" name="hebergement" defaultValue={data.registre.hebergement} />
      </label>
    </div>

    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div role="region" tabindex="0" aria-label={tNav.tableauDefilant}  class="overflow-x-auto">
      <table class="ui-tableau min-w-[880px]">
        <thead>
          <tr>
            <th>{t.colTraitement}</th>
            <th>{t.colBaseLegale}</th>
            <th>{t.colDonnees}</th>
            <th>{t.colDestinataires}</th>
            <th>{t.colActif}</th>
            <th>{t.colConservation}</th>
          </tr>
        </thead>
        <tbody>
          {#each data.traitements as traitement (traitement.code)}
            <tr>
              <td>
                <p class="font-medium">{traitement.finalite}</p>
                <input
                  class="ui-champ mt-2 text-xs"
                  name={`notes-${traitement.code}`}
                  placeholder={t.notesPlaceholder}
                  defaultValue={traitement.entree.notes}
                  aria-label={`${t.notesPlaceholder} — ${traitement.finalite}`}
                />
              </td>
              <td class="text-encre-douce">{traitement.baseLegale}</td>
              <td class="text-encre-douce">{traitement.donnees}</td>
              <td class="text-encre-douce">{traitement.destinataires}</td>
              <td>
                <label class="flex min-h-11 min-w-11 items-center gap-2">
                  <input defaultChecked={traitement.entree.actif} name={`actif-${traitement.code}`} type="checkbox" />
                  <span class="sr-only">{tf(t.actifSr, { finalite: traitement.finalite }, data.langue)}</span>
                </label>
              </td>
              <td>
                <input
                  class="ui-champ w-24"
                  max={data.dureeMax}
                  min="1"
                  name={`duree-${traitement.code}`}
                  type="number"
                  defaultValue={traitement.entree.dureeMois}
                  aria-label={`${t.colConservation} (mois) — ${traitement.finalite}`}
                />
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>

    <p class="text-xs text-encre-douce">
      {tf(t.rDurees, { max: data.dureeMax }, data.langue)}
    </p>

    <button class="ui-bouton ui-bouton--primaire" type="submit">{t.enregistrerRegistre}</button>
  </form>
</main>
