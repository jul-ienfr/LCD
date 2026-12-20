<script lang="ts">
  import { formaterMessage as tf } from "@/lib/i18n/message";
  import type { ActionData, PageData } from "./$types";

  let { data, form }: { data: PageData; form: ActionData } = $props();

  const statuts = $derived(data.statuts);
  const t = $derived(data.t);
  const langue = $derived(data.langue);
  const libellesProspect = $derived(t.transitionsProspect as unknown as Record<string, string>);
  const libellesOffre = $derived(t.transitionsOffre as unknown as Record<string, string>);
  const sources = $derived<Record<string, string>>({
    site: t.sourceSite,
    manuel: t.sourceManuel,
    recommandation: t.sourceRecommandation,
    salon: t.sourceSalon,
  });

  function messageAction(valeur: { ok?: boolean; code?: string; message?: string; statut?: string; titre?: string } | null): string {
    if (!valeur) return "";
    if (valeur.code === "okStatutProspect") {
      const code = valeur.statut ?? "";
      return tf(t.okStatutProspect, { statut: statuts[code] ?? code }, langue);
    }
    if (valeur.code === "okStatutOffre") {
      const code = valeur.statut ?? "";
      return tf(t.okStatutOffre, { statut: statuts[code] ?? code }, langue);
    }
    if (valeur.code === "okOffreCreee") {
      return tf(t.okOffreCreee, { titre: valeur.titre ?? "" }, langue);
    }
    if (valeur.code && valeur.code !== "metier") {
      return (t as unknown as Record<string, string>)[valeur.code] ?? valeur.message ?? "";
    }
    return valeur.message ?? "";
  }
</script>

<svelte:head>
  <title>{tf(t.metaProspect, { nom: data.prospect.nom }, langue)}</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-3xl space-y-8 px-6 py-12">
  <header class="flex flex-wrap items-end justify-between gap-4">
    <div class="space-y-2">
      <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">{t.surtitreProspect}</p>
      <h1 class="text-3xl font-semibold tracking-tight">{data.prospect.nom}</h1>
      <p class="text-encre-douce">{sources[data.prospect.source] ?? data.prospect.source}{data.prospect.email ? ` · ${data.prospect.email}` : ""}{data.prospect.telephone ? ` · ${data.prospect.telephone}` : ""}</p>
    </div>
    <a class="ui-lien-action text-sm" href="/commercial">{t.retourPipeline}</a>
  </header>

  {#if form?.code}
    <p class:ui-alerte--danger={!form.ok} class:ui-alerte--succes={form.ok} class="ui-alerte" role={form.ok ? "status" : "alert"}>{messageAction(form)}</p>
  {/if}

  <section class="ui-carte space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h2 class="text-lg font-semibold">{t.statut}</h2>
      <span class="ui-etiquette">{statuts[data.prospect.statut] ?? data.prospect.statut}</span>
    </div>
    {#if data.transitionsProspect.length > 0}
      <div class="flex flex-wrap gap-2">
        {#each data.transitionsProspect as statut (statut)}
          <form method="POST" action="?/statutProspect">
            <input type="hidden" name="prospectId" value={data.prospect.id} />
            <input type="hidden" name="statut" value={statut} />
            <button class="ui-bouton ui-bouton--secondaire ui-bouton--petit" type="submit">{libellesProspect[statut] ?? statut}</button>
          </form>
        {/each}
      </div>
    {/if}
    {#if data.prospect.notes}<p class="whitespace-pre-line text-sm text-encre-douce">{data.prospect.notes}</p>{/if}
  </section>

  <section class="ui-carte space-y-4">
    <h2 class="text-lg font-semibold">{t.nouvelleOffre}</h2>
    <form method="POST" action="?/creerOffre" class="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="prospectId" value={data.prospect.id} />
      <label class="ui-champ-groupe"><span class="ui-label">{t.titreOffre}</span><input class="ui-champ" name="titre" required /></label>
      <label class="ui-champ-groupe"><span class="ui-label">{t.montant}</span><input class="ui-champ" name="montantEuros" inputmode="decimal" placeholder={t.montantPlaceholder} required /></label>
      <label class="ui-champ-groupe"><span class="ui-label">{t.logementFacultatif}</span>
        <select class="ui-champ" name="logementId">
          <option value="">{t.aucunLogement}</option>
          {#each data.logements as logement (logement.id)}<option value={logement.id}>{logement.nom}</option>{/each}
        </select>
      </label>
      <label class="ui-champ-groupe"><span class="ui-label">{t.notes}</span><input class="ui-champ" name="notes" /></label>
      <div class="sm:col-span-2"><button class="ui-bouton ui-bouton--primaire" type="submit">{t.creerOffre}</button></div>
    </form>
  </section>

  <section class="space-y-3">
    <h2 class="text-lg font-semibold">{tf(t.offresTitre, { n: data.offres.length }, langue)}</h2>
    {#if data.offres.length === 0}
      <p class="ui-carte border-dashed text-encre-douce">{t.aucuneOffre}</p>
    {:else}
      <ul class="space-y-3">
        {#each data.offres as offre (offre.id)}
          <li class="ui-carte">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p class="font-medium">{offre.titre}</p>
                <p class="text-sm text-encre-douce">{offre.montant}{offre.logement ? ` · ${offre.logement}` : ""}</p>
              </div>
              <span class="ui-etiquette">{statuts[offre.statut] ?? offre.statut}</span>
            </div>
            {#if offre.notes}<p class="mt-2 text-sm text-encre-douce">{offre.notes}</p>{/if}
            {#if offre.transitions.length > 0}
              <div class="mt-3 flex flex-wrap gap-2">
                {#each offre.transitions as statut (statut)}
                  <form method="POST" action="?/statutOffre">
                    <input type="hidden" name="offreId" value={offre.id} />
                    <input type="hidden" name="statut" value={statut} />
                    <button class="ui-bouton ui-bouton--secondaire ui-bouton--petit" type="submit">{libellesOffre[statut] ?? statut}</button>
                  </form>
                {/each}
              </div>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
  </section>
</main>
