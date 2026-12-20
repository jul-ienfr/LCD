
  <script lang="ts">
  import { formaterMessage as tf } from "@/lib/i18n/message";
  import type { ActionData, PageData } from "./$types";
  import { page } from "$app/state";
  
  import ConfirmationAction from "@/lib/components/ui/confirmation-action.svelte";

  let { data, form }: { data: PageData; form: ActionData } = $props();

  const t = $derived(data.t);
  const erreur = $derived(
    (form as { erreur?: string } | null)?.erreur ?? null,
  );
  const succes = $derived((form as { ok?: string } | null)?.ok ?? null);
  const jetonAffiche = $derived(
    (form as { jeton?: string } | null)?.jeton ?? null,
  );

  const libelleType: Record<string, string> = $derived({
    gache_immeuble: t.gacheImmeuble,
    gache_logement: t.gacheLogement,
    portail: t.portail,
  });

  const libelleProfil: Record<string, string> = $derived({
    standard: t.gardeStandard,
    strict: t.gardeStrict,
    libre: t.gardeLibre,
  });

  const libelleModele: Record<string, string> = $derived({
    audio: t.audio,
    video: t.video,
  });

  const pageActive = $derived(page);
</script>

<svelte:head>
  <title>{t.titrePage}</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-5xl space-y-8 px-6 py-12">
  <header class="space-y-2">
    <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">
      {t.espace}
    </p>
    <h1 class="text-3xl font-semibold tracking-tight">{t.titre}</h1>
    <p class="text-encre-douce">{t.description}</p>
  </header>

  {#if succes}
    <p class="rounded-lg border border-succes/40 bg-succes/10 px-4 py-3" role="status">
      {t[succes as keyof typeof t]}
    </p>
  {/if}
  {#if erreur}
    <p class="rounded-lg border border-alerte/40 bg-alerte/10 px-4 py-3" role="alert">
      {t[erreur as keyof typeof t]}
    </p>
  {/if}

  {#if data.sites.length === 0}
    <section class="rounded-xl border border-bordure p-6">
      <h2 class="text-xl font-semibold">{t.aucunSite}</h2>
      <p class="mt-1 text-encre-douce">{t.aucunSiteAide}</p>
    </section>
  {/if}

  <section class="rounded-xl border border-bordure p-6">
    <h2 class="text-xl font-semibold">{t.creerSite}</h2>
    <form method="POST" action="?/creerSite" class="mt-4 grid gap-4 sm:grid-cols-2">
      <label class="block">
        <span class="text-sm font-medium">{t.code}</span>
        <input name="code" required class="mt-1 min-h-11 w-full rounded-lg border border-bordure px-3" />
      </label>
      <label class="block">
        <span class="text-sm font-medium">{t.nom}</span>
        <input name="nom" required class="mt-1 min-h-11 w-full rounded-lg border border-bordure px-3" />
      </label>
      <label class="block">
        <span class="text-sm font-medium">{t.boxId}</span>
        <input name="boxId" required class="mt-1 min-h-11 w-full rounded-lg border border-bordure px-3" />
      </label>
      <label class="block">
        <span class="text-sm font-medium">{t.baseUrl}</span>
        <input name="baseUrl" type="url" required placeholder="https://" class="mt-1 min-h-11 w-full rounded-lg border border-bordure px-3" />
        <span class="mt-1 block text-xs text-encre-douce">{t.baseUrlAide}</span>
      </label>
      <label class="block">
        <span class="text-sm font-medium">{t.jetonRef}</span>
        <input name="jetonRef" class="mt-1 min-h-11 w-full rounded-lg border border-bordure px-3" />
        <span class="mt-1 block text-xs text-encre-douce">{t.jetonRefAide}</span>
      </label>
      <div class="sm:col-span-2">
        <button type="submit" class="min-h-11 rounded-lg bg-encre px-5 font-medium text-fond">
          {t.enregistrer}
        </button>
      </div>
    </form>
  </section>

  {#each data.sites as site (site.id)}
    <section class="space-y-6 rounded-xl border border-bordure p-6">
      <header class="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 class="text-xl font-semibold">{site.nom}</h2>
          <p class="text-sm text-encre-douce">{site.code} · {site.boxId}</p>
        </div>
        <p class="text-sm" class:font-medium={site.enLigne}>
          {site.enLigne ? t.enLigne : t.horsLigne}
        </p>
      </header>

      <div class="rounded-lg border border-bordure bg-surface-2 p-4">
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <h3 class="font-semibold">{t.agentTitre}</h3>
          <p class="text-sm" class:font-medium={site.agent.actif}>
            {site.agent.actif ? t.agentActif : t.agentInactif}
          </p>
        </div>
        <p class="mt-1 text-sm text-encre-douce">{t.agentAide}</p>
        {#if site.agent.actif}
          <p class="mt-2 text-sm text-encre-douce">
            {site.agent.prefixe ?? ""} ·
            {site.agent.dernierContactLe
              ? tf(t.agentDernierContact, { date: new Date(site.agent.dernierContactLe).toLocaleString() }, data.langue)
              : t.agentJamaisContacte}
          </p>
        {/if}

        {#if jetonAffiche && form?.ok === "okAgentJeton"}
          <div class="mt-3 rounded-lg border border-accent/50 bg-accent-douce p-3">
            <p class="font-medium">{t.agentJetonTitre}</p>
            <p class="mt-1 text-sm">{t.agentJetonAide}</p>
            <code class="mt-2 block break-all rounded bg-surface px-3 py-2 text-sm">{jetonAffiche}</code>
          </div>
        {/if}

        <div class="mt-3 flex flex-wrap items-end gap-3">
          <form method="POST" action="?/agentTransport" class="flex flex-wrap items-end gap-2">
            <input type="hidden" name="siteId" value={site.id} />
            <label class="block">
              <span class="text-sm font-medium">{t.agentTransport}</span>
              <select name="transport" class="mt-1 min-h-11 rounded-lg border border-bordure px-3">
                <option value="https" selected={site.agent.transport === "https"}>
                  {t.agentTransportHttps}
                </option>
                <option value="wireguard" selected={site.agent.transport === "wireguard"}>
                  {t.agentTransportWireguard}
                </option>
              </select>
            </label>
            <button type="submit" class="min-h-11 rounded-lg border border-bordure px-4 font-medium">
              {t.enregistrer}
            </button>
          </form>

          <form method="POST" action="?/agentJeton">
            <input type="hidden" name="siteId" value={site.id} />
            <button type="submit" class="min-h-11 rounded-lg border border-bordure px-4 font-medium">
              {t.agentJetonBouton}
            </button>
          </form>

          {#if site.agent.actif}
            <ConfirmationAction
              langue={data.langue}
              action="agentRevoquer"
              cible={site.id}
              libelle={t.agentRevoquer}
              champs={{ siteId: site.id }}
            />
          {/if}
        </div>
        {#if site.agent.actif}
          <p class="mt-2 text-xs text-encre-douce">{t.agentRevoquerAide}</p>
        {/if}
      </div>

      <div class="space-y-3">
        <h3 class="font-semibold">{t.intercoms}</h3>
        {#if site.intercoms.length === 0}
          <p class="text-encre-douce">{t.aucunIntercom}</p>
        {/if}
        <ul class="space-y-2">
          {#each site.intercoms as intercom (intercom.id)}
            <li class="rounded-lg border border-bordure p-3">
              <p class="font-medium">{intercom.libelle}</p>
              <p class="text-sm text-encre-douce">
                {t.deviceApiId} : {intercom.deviceApiId} · {libelleModele[intercom.kind]}
              </p>
              {#if intercom.videoIndisponible}
                <p class="text-sm text-encre-douce">{t.videoIndisponible}</p>
              {/if}
            </li>
          {/each}
        </ul>

        <form method="POST" action="?/creerIntercom" class="grid gap-3 sm:grid-cols-2">
          <input type="hidden" name="siteId" value={site.id} />
          <label class="block">
            <span class="text-sm font-medium">{t.libelle}</span>
            <input name="libelle" required class="mt-1 min-h-11 w-full rounded-lg border border-bordure px-3" />
          </label>
          <label class="block">
            <span class="text-sm font-medium">{t.deviceApiId}</span>
            <input name="deviceApiId" type="number" min="1" required class="mt-1 min-h-11 w-full rounded-lg border border-bordure px-3" />
            <span class="mt-1 block text-xs text-encre-douce">{t.deviceApiIdAide}</span>
          </label>
          <label class="block">
            <span class="text-sm font-medium">{t.modele}</span>
            <select name="kind" class="mt-1 min-h-11 w-full rounded-lg border border-bordure px-3">
              {#each data.modeles as modele (modele)}
                <option value={modele}>{libelleModele[modele]}</option>
              {/each}
            </select>
          </label>
          <div class="sm:col-span-2">
            <button type="submit" class="min-h-11 rounded-lg border border-bordure px-5 font-medium">
              {t.ajouterIntercom}
            </button>
          </div>
        </form>
      </div>

      <div class="space-y-3">
        <h3 class="font-semibold">{t.portes}</h3>
        {#if site.portes.length === 0}
          <p class="text-encre-douce">{t.aucunePorte}</p>
        {/if}
        <ul class="space-y-3">
          {#each site.portes as porte (porte.id)}
            <li class="space-y-3 rounded-lg border border-bordure p-3">
              <div>
                <p class="font-medium">{porte.code}</p>
                <p class="text-sm text-encre-douce">
                  {libelleType[porte.type]} · {porte.scriptCible}
                </p>
                <p class="text-sm text-encre-douce">
                  {t.profilGarde} : {libelleProfil[porte.guardProfile]}
                </p>
                <p class="text-xs text-encre-douce">{t.profilIndicatif}</p>
              </div>

              <div>
                <p class="text-sm font-medium">{t.logementsAutorises}</p>
                {#if !porte.utilisee}
                  <p class="text-sm text-encre-douce">{t.aucunLogementAssocie}</p>
                {:else}
                  <p class="text-sm text-encre-douce">{porte.logements.join(", ")}</p>
                {/if}
              </div>

              <form method="POST" action="?/associer" class="space-y-2">
                <input type="hidden" name="porteId" value={porte.id} />
                <fieldset>
                  <legend class="text-sm font-medium">{t.associer}</legend>
                  <p class="text-xs text-encre-douce">{t.associerAide}</p>

                  <!-- Les logements déjà associés, seuls rendus par défaut :
                       un parc réel compte des milliers de lignes, et les
                       afficher toutes produisait une page de plusieurs Mo. -->
                  {#if porte.logementsOuverture.length > 0}
                    <ul class="mt-2 space-y-1">
                      {#each porte.logementsOuverture as logement (logement.id)}
                        <li>
                          <label class="inline-flex min-h-11 items-center gap-2">
                            <input
                              type="checkbox"
                              name="logementIds"
                              value={logement.id}
                              checked
                              class="h-5 w-5"
                            />
                            <span>{logement.nom} ({logement.code})</span>
                          </label>
                        </li>
                      {/each}
                    </ul>
                  {/if}

                  <!-- Recherche : plafonnée à 20 résultats, pour AJOUTER un
                       logement sans rendre tout le parc. -->
                  <div class="mt-3 flex flex-wrap items-end gap-2">
                    <label class="block grow">
                      <span class="text-xs font-medium">{t.rechercherLogement}</span>
                      <input
                        name="recherche"
                        value={data.recherche}
                        class="mt-1 min-h-11 w-full rounded-lg border border-bordure px-3"
                      />
                    </label>
                    <button
                      type="submit"
                      formmethod="GET"
                      formaction="/hote/portes"
                      class="min-h-11 rounded-lg border border-bordure px-4 font-medium"
                    >
                      {t.chercher}
                    </button>
                  </div>

                  {#if data.recherche && data.logements.length === 0}
                    <p class="text-sm text-encre-douce">{t.aucunResultat}</p>
                  {:else if data.logements.length > 0}
                    <ul class="mt-2 space-y-1">
                      {#each data.logements as logement (logement.id)}
                        <li>
                          <label class="inline-flex min-h-11 items-center gap-2">
                            <input
                              type="checkbox"
                              name="logementIds"
                              value={logement.id}
                              class="h-5 w-5"
                            />
                            <span>{logement.nom} ({logement.code})</span>
                          </label>
                        </li>
                      {/each}
                    </ul>
                  {/if}
                </fieldset>
                <button type="submit" class="min-h-11 rounded-lg border border-bordure px-5 font-medium">
                  {t.enregistrer}
                </button>
              </form>

              {#if porte.utilisee && porte.logementsOuverture.length > 0}
                <!-- Ouverture (US4) : d'abord choisir le logement qui agit, puis
                     confirmer explicitement. Le premier geste ne peut rien
                     ouvrir : il ne fait qu'afficher la confirmation. -->
                <form method="GET" class="space-y-2 border-t border-bordure pt-3">
                  <label class="block">
                    <span class="text-sm font-medium">{t.ouvrirPourLogement}</span>
                    <select
                      name="cible"
                      class="mt-1 min-h-11 w-full rounded-lg border border-bordure px-3"
                    >
                      {#each porte.logementsOuverture as logement (logement.id)}
                        <option value={logement.code}>
                          {logement.nom} ({logement.code})
                        </option>
                      {/each}
                    </select>
                  </label>
                  <input type="hidden" name="confirmer" value="ouvrir_{porte.code}" />
                  <button
                    type="submit"
                    class="min-h-11 rounded-lg bg-encre px-5 font-medium text-fond"
                  >
                    {t.ouvrir}
                  </button>
                </form>

                {#if pageActive.url.searchParams.get("confirmer") === `ouvrir_${porte.code}`}
                  {@const codeChoisi = pageActive.url.searchParams.get("cible") ?? ""}
                  {@const logementChoisi = porte.logementsOuverture.find((l) => l.code === codeChoisi)}
                  {#if logementChoisi}
                    <div class="ui-alerte ui-alerte--danger space-y-2" role="group">
                      <p class="font-semibold">{t.ouvrirConfirmer}</p>
                      <p>
                        {tf(t.ouvrirQuestion, { logement: logementChoisi.nom, porte: porte.code }, data.langue)}
                      </p>
                      <p class="text-xs">{t.ouvrirAide}</p>
                      <div class="flex flex-wrap items-center gap-2">
                        <form method="POST" action="?/ouvrir">
                          <input type="hidden" name="confirmation" value="ouvrir" />
                          <input type="hidden" name="porteId" value={porte.id} />
                          <input type="hidden" name="logementId" value={logementChoisi.id} />
                          <button
                            type="submit"
                            class="min-h-11 rounded-lg bg-alerte px-5 font-medium text-fond"
                          >
                            {t.ouvrirConfirmerBouton}
                          </button>
                        </form>
                        <a
                          class="inline-flex min-h-11 items-center rounded-lg border border-bordure px-5"
                          href={pageActive.url.pathname}
                        >
                          {t.annuler}
                        </a>
                      </div>
                    </div>
                  {/if}
                {/if}
              {/if}
            </li>
          {/each}
        </ul>

        <form method="POST" action="?/creerPorte" class="grid gap-3 sm:grid-cols-2">
          <input type="hidden" name="siteId" value={site.id} />
          <label class="block">
            <span class="text-sm font-medium">{t.code}</span>
            <input name="code" required class="mt-1 min-h-11 w-full rounded-lg border border-bordure px-3" />
          </label>
          <label class="block">
            <span class="text-sm font-medium">{t.type}</span>
            <select name="type" class="mt-1 min-h-11 w-full rounded-lg border border-bordure px-3">
              {#each data.types as type (type)}
                <option value={type}>{libelleType[type]}</option>
              {/each}
            </select>
          </label>
          <label class="block">
            <span class="text-sm font-medium">{t.scriptCible}</span>
            <input name="scriptCible" required class="mt-1 min-h-11 w-full rounded-lg border border-bordure px-3" />
            <span class="mt-1 block text-xs text-encre-douce">{t.scriptCibleAide}</span>
          </label>
          <label class="block">
            <span class="text-sm font-medium">{t.profilGarde}</span>
            <select name="guardProfile" class="mt-1 min-h-11 w-full rounded-lg border border-bordure px-3">
              {#each data.profils as profil (profil)}
                <option value={profil}>{libelleProfil[profil]}</option>
              {/each}
            </select>
          </label>
          <label class="block sm:col-span-2">
            <span class="text-sm font-medium">{t.intercoms}</span>
            <select name="intercomId" class="mt-1 min-h-11 w-full rounded-lg border border-bordure px-3">
              <option value="">—</option>
              {#each site.intercoms as intercom (intercom.id)}
                <option value={intercom.id}>{intercom.libelle}</option>
              {/each}
            </select>
          </label>
          <div class="sm:col-span-2">
            <button type="submit" class="min-h-11 rounded-lg border border-bordure px-5 font-medium">
              {t.ajouterPorte}
            </button>
          </div>
        </form>
      </div>
    </section>
  {/each}
</main>
