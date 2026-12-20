<script lang="ts">
  import type { ActionData, PageData } from "./$types";
  
  

  import { formaterMessage as tf } from "@/lib/i18n/message";

  let { data, form }: { data: PageData; form: ActionData } = $props();

  const tNav = $derived(data.tNav);
  const t = $derived(data.t);
  const statuts = $derived(data.libellesStatuts);

  function libelle(cle: string, repli: string): string {
    const valeur = (t as unknown as Record<string, unknown>)[cle];
    return typeof valeur === "string" ? valeur : repli;
  }

  const CLES_OK: Record<string, string> = {
    import: "recOkImport",
    applique: "recOkApplique",
    ignore: "recOkIgnore",
  };
  const CLES_ERREUR: Record<string, string> = {
    logement: "recErreurLogement",
    PRICING_INDISPONIBLE: "recErreurPricing",
    RECOMMANDATION_INVALIDE: "recErreurRecommandation",
  };
  const texteOk = $derived(
    data.messageOk && CLES_OK[data.messageOk]
      ? libelle(CLES_OK[data.messageOk]!, data.messageOk)
      : null,
  );
  const codeErreur = $derived(
    (form as { erreur?: string } | null)?.erreur ?? data.messageErreur,
  );
  const texteErreur = $derived(
    codeErreur
      ? libelle(CLES_ERREUR[codeErreur] ?? "", t.recErreurInattendue)
      : null,
  );
</script>

<svelte:head>
  <title>{t.recTitreMeta}</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-6xl space-y-8 px-6 py-12">
  <header class="space-y-2">
    <h1 class="text-3xl font-semibold tracking-tight">{t.recTitre}</h1>
    <p class="text-encre-douce">
      {t.recIntro}
    </p>
  </header>

  {#if texteOk}
    <p class="ui-carte border-dashed">
      {texteOk}
      {#if data.joursImportes} ({tf(t.recJours, { n: data.joursImportes }, data.langue)}){/if}
      {#if data.prixApplique} {tf(t.recNouveauPrix, { prix: data.prixApplique }, data.langue)}{/if}
      {#if data.prixBorne} {t.recBorne}{/if}
    </p>
  {/if}
  {#if texteErreur}
    <p class="ui-carte ui-texte-danger" role="alert">{texteErreur}</p>
  {/if}

  <section class="ui-carte space-y-3">
    <h2 class="text-lg font-semibold">{t.recSources}</h2>
    <ul class="flex flex-wrap gap-2 text-sm">
      {#each data.partenaires as partenaire (partenaire.nom)}
        <li class="ui-etiquette-ui">
          {partenaire.nom} — {partenaire.disponible ? t.recActif : t.recIndisponible}
        </li>
      {/each}
    </ul>
    <p class="text-sm text-encre-douce">
      {tf(t.recBornes, {
        min: data.bornesAffichees.min,
        max: data.bornesAffichees.max,
      }, data.langue)}
    </p>
  </section>

  <form method="POST" action="?/importer" class="ui-carte flex flex-wrap items-end gap-3">
    <label class="ui-champ-groupe">
      <span class="ui-label">{t.logement}</span>
      <select class="ui-champ" name="logementId">
        {#each data.logements as logement (logement.id)}
          <option value={logement.id}>{logement.nom}</option>
        {/each}
      </select>
    </label>
    <label class="ui-champ-groupe">
      <span class="ui-label">{t.du}</span>
      <input class="ui-champ" type="date" name="debut" value={data.debut} />
    </label>
    <label class="ui-champ-groupe">
      <span class="ui-label">{t.au}</span>
      <input class="ui-champ" type="date" name="fin" value={data.fin} />
    </label>
    <button class="ui-bouton" type="submit">{t.recImporter}</button>
    <button
      class="ui-bouton ui-bouton--secondaire"
      type="submit"
      name="horizon"
      value="548"
    >
      {t.recImporter18}
    </button>
  </form>

  <nav class="flex flex-wrap gap-2 text-sm">
    {#each data.statuts as statut (statut)}
      <a
        class="ui-lien-action"
        class:font-semibold={statut === data.statut}
        href={`/hote/prix/recommandations?statut=${statut}&debut=${data.debut}&fin=${data.fin}`}
      >
        {statut === "proposee" ? t.recADecider : statut}
      </a>
    {/each}
    <span class="text-encre-douce">{tf(t.recJours, { n: data.total }, data.langue)}</span>
  </nav>

  {#if data.lignes.length === 0}
    <p class="ui-carte border-dashed text-encre-douce">
      {t.recAucune}
    </p>
  {:else}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div role="region" tabindex="0" aria-label={tNav.tableauDefilant}  class="overflow-x-auto">
      <table class="ui-tableau w-full min-w-[420px] text-sm">
      <thead>
        <tr>
          <th scope="col">{t.recColJour}</th>
          <th scope="col">{t.recColLogement}</th>
          <th scope="col">{t.recColPrixActuel}</th>
          <th scope="col">{t.recColPrixRecommande}</th>
          <th scope="col">{t.recColEcart}</th>
          <th scope="col">{t.recColConfiance}</th>
          <th scope="col">{t.recColPourquoi}</th>
          <th scope="col">{t.recColDecision}</th>
        </tr>
      </thead>
      <tbody>
        {#each data.lignes as ligne (ligne.id)}
          <tr>
            <td>{ligne.jour}</td>
            <td>{ligne.logementNom}</td>
            <td>{ligne.prixActuelAffiche}</td>
            <td class="font-semibold">{ligne.prixRecommande}</td>
            <td class:ui-texte-danger={ligne.ecart !== null && ligne.ecart > 0}>
              {ligne.ecart === null ? "—" : `${ligne.ecart > 0 ? "+" : ""}${ligne.ecart} %`}
            </td>
            <td>{tf(t.recConfianceSur, { valeur: ligne.confiance }, data.langue)}</td>
            <td class="text-encre-douce">{ligne.explication}</td>
            <td>
              {#if ligne.statut === "proposee"}
                <div class="space-y-2">
                  <form method="POST" action="?/appliquer">
                    <input type="hidden" name="recommandationId" value={ligne.id} />
                    <input type="hidden" name="debut" value={data.debut} />
                    <input type="hidden" name="fin" value={data.fin} />
                    <input type="hidden" name="minCentimes" value={data.bornes.minCentimes} />
                    <input type="hidden" name="maxCentimes" value={data.bornes.maxCentimes} />
                    <button class="ui-bouton" type="submit">{t.recAppliquer}</button>
                  </form>
                  <form method="POST" action="?/ignorer">
                    <input type="hidden" name="recommandationId" value={ligne.id} />
                    <input type="hidden" name="debut" value={data.debut} />
                    <input type="hidden" name="fin" value={data.fin} />
                    <button class="ui-bouton ui-bouton--fantome" type="submit">{t.recIgnorer}</button>
                  </form>
                </div>
              {:else}
                <span class="ui-etiquette-ui">{statuts[ligne.statut] ?? ligne.statut}</span>
              {/if}
            </td>
          </tr>
        {/each}
        </tbody>
      </table>
    </div>
  {/if}

  <p class="text-sm">
    <a class="ui-lien-action" href="/hote/prix">{t.recRetour}</a>
  </p>
</main>

{#if data.comparaisonRevPar && data.comparaisonRevPar.periode}
  <section class="mx-auto max-w-6xl space-y-3 px-6 pb-12">
    <h2 class="text-lg font-semibold">{t.recRevparTitre}</h2>
    <p class="text-sm text-encre-douce">
      {tf(t.recRevparTexte, {
        avant: data.comparaisonRevPar.periode.avant,
        apres: data.comparaisonRevPar.periode.apres,
        decisions: data.comparaisonRevPar.decisionsAppliquees,
      }, data.langue)}
    </p>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div role="region" tabindex="0" aria-label={tNav.tableauDefilant}  class="overflow-x-auto">
      <table class="ui-tableau w-full min-w-[420px] text-sm">
      <thead>
        <tr>
          <th scope="col">{t.recColLogement}</th>
          <th scope="col">{t.recRevparRealise}</th>
          <th scope="col">{t.recRevparProjete}</th>
          <th scope="col">{t.recColEcart}</th>
        </tr>
      </thead>
      <tbody>
        {#each data.comparaisonRevPar.lignes as ligne (ligne.logementId)}
          <tr>
            <td>{ligne.logementNom}</td>
            <td>{ligne.revParAvant ?? "—"}</td>
            <td>{ligne.revParApres ?? "—"}</td>
            <td>
              {ligne.ecartPourcent === null
                ? t.recAMesurer
                : `${ligne.ecartPourcent > 0 ? "+" : ""}${ligne.ecartPourcent} %`}
            </td>
          </tr>
        {/each}
      </tbody>
      </table>
    </div>
  </section>
{/if}
