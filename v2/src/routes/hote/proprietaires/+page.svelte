
  <script lang="ts">
  import { formaterMessage as tf } from "@/lib/i18n/message";
  import type { ActionData, PageData } from "./$types";
  import ConfirmationAction from "@/lib/components/ui/confirmation-action.svelte";
  

  let { data, form }: { data: PageData; form: ActionData } = $props();

  const t = $derived(data.t);
  const erreur = $derived((form as { erreur?: string } | null)?.erreur ?? data.erreur);

  const messages: Record<string, string> = $derived({
    commission: t.msgCommission,
    charges: t.msgCharges,
    mode: t.msgMode,
    statut: t.msgStatut,
    dates: t.msgDates,
    notes: t.msgNotes,
    logement: t.msgLogement,
    proprietaire: t.msgProprietaire,
    visibilite: t.msgVisibilite,
    inattendu: t.msgInattendu,
  });
</script>

<svelte:head>
  <title>{t.titrePage}</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-4xl space-y-8 px-6 py-12">
  <header class="flex flex-wrap items-end justify-between gap-4">
    <div class="space-y-2">
      <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">
        {t.espace}
      </p>
      <h1 class="text-3xl font-semibold tracking-tight">{t.titre}</h1>
      <p class="text-encre-douce">{t.description}</p>
    </div>
    <a class="ui-lien-action text-sm" href="/hote/entite">{t.entiteLien}</a>
  </header>

  {#if data.ok}
    <p role="status" class="ui-alerte ui-alerte--ok">
      {data.ok === "retire"
        ? t.okRetire
        : data.okProprietaire && data.okLogement
          ? tf(t.okRattache, { proprietaire: data.okProprietaire, logement: data.okLogement }, data.langue)
          : t.okEnregistre}
    </p>
  {/if}
  {#if erreur}
    <p class="ui-alerte ui-alerte--danger" role="alert">{messages[erreur] ?? erreur}</p>
  {/if}

  {#if data.proprietaires.length === 0}
    <p role="status" class="ui-alerte ui-alerte--alerte">{t.aucunProprietaire}</p>
  {:else}
    <section class="ui-carte space-y-4">
      <div>
        <h2 class="text-lg font-semibold">{t.enregistrerMandat}</h2>
        <p class="mt-1 text-sm text-encre-douce">{t.aideMandat}</p>
      </div>
      <form class="space-y-4" method="POST" action="?/assigner">
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label class="space-y-2">
            <span class="ui-label">{t.proprietaire}</span>
            <select class="ui-champ" name="userId" required>
              {#each data.proprietaires as proprietaire (proprietaire.id)}
                <option value={proprietaire.id}>{proprietaire.name} ({proprietaire.email})</option>
              {/each}
            </select>
          </label>
          <label class="space-y-2">
            <span class="ui-label">{t.logement}</span>
            <select class="ui-champ" name="logementId" required>
              {#each data.logements as logement (logement.id)}
                <option value={logement.id}>{logement.nom} ({logement.code})</option>
              {/each}
            </select>
          </label>
          <label class="space-y-2">
            <span class="ui-label">{t.commission}</span>
            <input class="ui-champ" inputmode="decimal" max="50" min="0" name="commission" step="0.5" type="number" value="20" />
          </label>
          <label class="space-y-2">
            <span class="ui-label">{t.chargesMensuelles}</span>
            <input class="ui-champ" inputmode="decimal" min="0" max="10000" name="charges" step="0.01" type="number" value="0" />
          </label>
        </div>
        <div class="grid gap-4 sm:grid-cols-2">
          <label class="space-y-2">
            <span class="ui-label">{t.mode}</span>
            <select class="ui-champ" name="mode">
              {#each data.modes as mode (mode.id)}
                <option value={mode.id}>{t.modes[mode.id] ?? mode.id}</option>
              {/each}
            </select>
          </label>
          <label class="space-y-2">
            <span class="ui-label">{t.statut}</span>
            <select class="ui-champ" name="statut">
              {#each data.statuts as statut (statut.id)}
                <option value={statut.id}>{t.statuts[statut.id] ?? statut.id}</option>
              {/each}
            </select>
          </label>
          <label class="space-y-2">
            <span class="ui-label">{t.debutFacultatif}</span>
            <input class="ui-champ" name="dateDebut" type="date" />
          </label>
          <label class="space-y-2">
            <span class="ui-label">{t.finFacultatif}</span>
            <input class="ui-champ" name="dateFin" type="date" />
          </label>
          <label class="space-y-2">
            <span class="ui-label">{t.visibilitePreuves}</span>
            <select class="ui-champ" name="visibilitePreuves">
              {#each data.visibilites as visibilite (visibilite.id)}
                <option value={visibilite.id}>{t.visibilites[visibilite.id] ?? visibilite.id}</option>
              {/each}
            </select>
            <span class="text-xs text-encre-faine">{t.aideVisibilite}</span>
          </label>
        </div>
        <label class="block space-y-2">
          <span class="ui-label">{t.notesFacultatif}</span>
          <textarea class="ui-champ min-h-20" maxlength="1000" name="notes"></textarea>
        </label>
        <button class="ui-bouton ui-bouton--primaire" type="submit">{t.enregistrer}</button>
      </form>
    </section>
  {/if}

  <section class="space-y-3">
    <h2 class="text-lg font-semibold">{tf(t.mandats, { n: data.assignations.length }, data.langue)}</h2>
    {#if data.assignations.length === 0}
      <p class="rounded-2xl border border-dashed border-bordure p-6 text-encre-douce">
        {t.aucunMandat}
      </p>
    {:else}
      <ul class="divide-y divide-bordure rounded-2xl border border-bordure bg-surface">
        {#each data.assignations as assignation (`${assignation.logementId}-${assignation.userId}`)}
          <li class="flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p class="font-medium">{assignation.logement}</p>
              <p class="text-sm text-encre-douce">{assignation.proprietaire} · {assignation.email}</p>
              <p class="text-xs text-encre-faine">
                {t.modes[assignation.mode] ?? assignation.mode}
                · {t.statuts[assignation.statut] ?? assignation.statut}
                · {t.commission.replace(" (%)", "")} {assignation.commission}
                · {t.chargesCourt} {assignation.charges}/{t.chargesMois}
                · {t.visibilitePreuves} : {t.visibilites[assignation.visibilite] ?? assignation.visibilite}
              </p>
              {#if assignation.dateDebut || assignation.dateFin}
                <p class="text-xs text-encre-faine">
                  {tf(t.dates, { debut: assignation.dateDebut, fin: assignation.dateFin }, data.langue)}
                </p>
              {/if}
              {#if assignation.notes}
                <p class="mt-1 text-xs text-encre-douce">{assignation.notes}</p>
              {/if}
            </div>
            <ConfirmationAction
              langue={data.langue}
              action="retirer"
              cible={`${assignation.logementId}:${assignation.userId}`}
              libelle={t.retirer}
              champs={{ logementId: assignation.logementId, userId: assignation.userId }}
            />
          </li>
        {/each}
      </ul>
    {/if}
  </section>

  <section class="space-y-3">
    <h2 class="text-lg font-semibold">{t.litigesTitre}</h2>
    <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <div class="ui-carte"><p class="text-sm text-encre-faine">{t.litigesTotal}</p><p class="mt-1 text-2xl font-semibold">{data.resumeLitiges.total}</p></div>
      <div class="ui-carte"><p class="text-sm text-encre-faine">{t.litigesOuverts}</p><p class="mt-1 text-2xl font-semibold">{data.resumeLitiges.ouverts}</p></div>
      <div class="ui-carte"><p class="text-sm text-encre-faine">{t.litigesTaux}</p><p class="mt-1 text-2xl font-semibold">{data.resumeLitiges.taux}</p><p class="text-xs text-encre-faine">{t.litigesTauxAide}</p></div>
      <div class="ui-carte"><p class="text-sm text-encre-faine">{t.litigesDelai}</p><p class="mt-1 text-2xl font-semibold">{data.resumeLitiges.delai}</p><p class="text-xs text-encre-faine">{t.litigesDelaiAide}</p></div>
    </div>

    {#if data.litiges.length === 0}
      <p class="rounded-2xl border border-dashed border-bordure p-6 text-encre-douce">
        {t.litigesAucun}
      </p>
    {:else}
      <ul class="divide-y divide-bordure rounded-2xl border border-bordure bg-surface">
        {#each data.litiges as litige (litige.id)}
          <li class="space-y-2 p-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p class="font-medium">{litige.proprietaire} · {litige.periode}</p>
                <p class="text-xs text-encre-faine">
                  {tf(t.litigesOuvertLe, { motif: litige.motif, date: litige.creeLe }, data.langue)}
                </p>
              </div>
              <span class="text-sm font-medium">{litige.statutLabel}</span>
            </div>
            <p class="text-sm text-encre-douce">{litige.description}</p>
            {#if litige.resolution}
              <p class="text-sm">
                {tf(t.litigesDecision, { decision: litige.resolution }, data.langue)}
              </p>
            {/if}
            {#if litige.statut === "ouvert"}
              <form method="POST" action="?/resoudreLitige" class="flex flex-wrap items-end gap-2">
                <input type="hidden" name="litigeId" value={litige.id} />
                <label class="space-y-1 text-sm">
                  <span class="ui-label">{t.litigesDecisionLabel}</span>
                  <select class="ui-champ py-1" name="statut">
                    <option value="accepte">{t.litigesAccepte}</option>
                    <option value="refuse">{t.litigesRefuse}</option>
                  </select>
                </label>
                <label class="min-w-64 flex-1 space-y-1 text-sm">
                  <span class="ui-label">{t.litigesReponse}</span>
                  <textarea class="ui-champ py-1" name="resolution" rows="2" maxlength="1000" required></textarea>
                </label>
                <button class="ui-bouton ui-bouton--secondaire ui-bouton--petit" type="submit">{t.enregistrer}</button>
              </form>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
  </section>

  <nav class="flex flex-wrap gap-4 text-sm">
    <a class="ui-lien-action" href="/proprio">{t.espaceProprio}</a>
  </nav>
</main>
