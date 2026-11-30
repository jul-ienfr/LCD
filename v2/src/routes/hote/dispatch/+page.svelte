<script lang="ts">
  import PageEntete from "@/lib/components/ui/page-entete.svelte";
  import Alerte from "@/lib/components/ui/alerte.svelte";
  import ConfirmationAction from "@/lib/components/ui/confirmation-action.svelte";
  import { traductionsDispatch } from "@/lib/i18n-dispatch";
  import { traductionsZones } from "@/lib/i18n-zones";
  import type { ActionData, PageData } from "./$types";
  import { traductionsNavigation } from "@/lib/i18n-nav";

  let { data, form }: { data: PageData; form: ActionData } = $props();
  const erreur = $derived((form as { erreur?: string } | null)?.erreur ?? data.erreur);

  const t = $derived(traductionsDispatch(data.langue));
  const tz = $derived(traductionsZones(data.langue));
  const tNav = $derived(traductionsNavigation(data.langue));

  const classes: Record<string, string> = {
    proposee: "ui-badge ui-badge--alerte",
    acceptee: "ui-badge ui-badge--accent",
    refusee: "ui-badge ui-badge--danger",
    retiree: "ui-badge",
  };
</script>

<svelte:head>
  <title>{t.titrePage}</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-6xl space-y-8 px-6 py-12">
  <PageEntete
    surtitre={t.surtitre}
    titre={t.titre}
    description={t.description}
  />

  {#if data.ok}
    <Alerte ton="ok">{data.ok === "retire" ? t.okRetire : t.okPropose}</Alerte>
  {/if}
  {#if erreur}
    <Alerte ton="danger">
      {erreur === "inattendu" ? t.erreurInattendue : erreur}
    </Alerte>
  {/if}

  {#if data.annuaire === 0}
    <Alerte ton="alerte">{t.aucunPrestataire}</Alerte>
  {/if}

  <section class="space-y-3">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <h2 class="text-lg font-semibold">{t.missionsAVenir(data.missions.length)}</h2>
      {#if data.zones.length > 0}
        <form class="flex flex-wrap items-end gap-2" method="GET">
          <label class="space-y-1">
            <span class="ui-label">{tz.colZone}</span>
            <select class="ui-champ py-2" name="zone">
              <option value="" selected={data.zone === ""}>—</option>
              {#each data.zones as zone (zone.id)}
                <option value={zone.id} selected={zone.id === data.zone}>
                  {zone.nom}
                </option>
              {/each}
            </select>
          </label>
          <button class="ui-bouton ui-bouton--secondaire ui-bouton--petit" type="submit">
            {t.filtrer}
          </button>
        </form>
      {/if}
    </div>
    {#if data.missions.length === 0}
      <p class="rounded-2xl border border-dashed border-bordure p-6 text-encre-douce">
        {t.aucuneMission}
      </p>
    {:else}
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <div role="region" tabindex="0" aria-label={tNav.tableauDefilant}  class="overflow-x-auto rounded-2xl border border-bordure bg-surface">
        <table class="ui-tableau min-w-[960px]">
          <thead>
            <tr>
              <th>{t.mission}</th>
              <th>{t.logement}</th>
              <th>{t.date}</th>
              <th>{t.assigne}</th>
              <th>{t.offreEnCours}</th>
              <th>{t.dispatcher}</th>
            </tr>
          </thead>
          <tbody>
            {#each data.missions as mission (mission.id)}
              <tr>
                <td>
                  <p class="font-mono text-xs">{mission.ref}</p>
                  <p class="mt-1 text-xs text-encre-douce">
                    {t.types[mission.type] ?? mission.type}
                    · {t.statutsMission[mission.statut] ?? mission.statut}
                  </p>
                </td>
                <td>{mission.logement}</td>
                <td>{mission.date}{mission.heure ? ` ${mission.heure}` : ""}</td>
                <td>{mission.assigne}</td>
                <td>
                  {#if mission.active}
                    <div class="space-y-1">
                      <span class={classes[mission.active.statut]}>
                        {t.statutsDispatch[mission.active.statut] ?? mission.active.statut}
                      </span>
                      <p class="text-xs text-encre-douce">{mission.active.prestataire}</p>
                      {#if mission.active.statut === "proposee"}
                        <ConfirmationAction
                          langue={data.langue}
                          action="retirer"
                          cible={mission.active.id}
                          libelle={t.retirerOffre}
                          champs={{ id: mission.active.id }}
                          classe="text-xs text-danger underline"
                        />
                      {/if}
                    </div>
                  {:else}
                    <span class="text-xs text-encre-faine">{t.aucuneOffre}</span>
                  {/if}
                </td>
                <td>
                  {#if mission.dispatchable && !mission.active}
                    {#if mission.candidats.length === 0}
                      <p class="max-w-56 text-xs text-encre-faine">{t.aucunCandidat}</p>
                    {:else}
                      <form class="space-y-2" method="POST" action="?/proposer">
                        <input name="missionId" type="hidden" value={mission.id} />
                        <input name="ref" type="hidden" value={mission.refOffre} />
                        <select
                          aria-label={t.prestatairePour(mission.ref)}
                          class="ui-champ text-xs"
                          name="prestataireId"
                          required
                        >
                          <option value="">{t.choisir}</option>
                          {#each mission.candidats as prestataire (prestataire.id)}
                            <option value={prestataire.id}>
                              {prestataire.nom}{prestataire.tarifHoraireCentimes !== null
                                ? ` · ${t.tarifHoraire(prestataire.tarifHoraireCentimes)}`
                                : ""}
                            </option>
                          {/each}
                        </select>
                        <input
                          aria-label={t.messagePour(mission.ref)}
                          class="ui-champ text-xs"
                          name="message"
                          placeholder={t.messagePlaceholder}
                        />
                        <button class="ui-bouton ui-bouton--secondaire ui-bouton--petit" type="submit">{t.proposer}</button>
                      </form>
                    {/if}
                  {:else}
                    <span class="text-xs text-encre-faine">
                      {mission.dispatchable ? t.enCours : t.nonDispatchable}
                    </span>
                  {/if}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  </section>

  <section class="space-y-3">
    <h2 class="text-lg font-semibold">{t.historique}</h2>
    {#if data.historique.length === 0}
      <p class="rounded-2xl border border-dashed border-bordure p-6 text-encre-douce">
        {t.aucuneOffreHistorique}
      </p>
    {:else}
      <ul class="space-y-2">
        {#each data.historique as dispatch (dispatch.id)}
          <li class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-bordure bg-surface p-4 text-sm">
            <div>
              <p class="font-mono text-xs text-encre-faine">{dispatch.ref} · {dispatch.mission}</p>
              <p class="mt-1">
                {dispatch.prestataire}{dispatch.message ? ` — ${dispatch.message}` : ""}
              </p>
            </div>
            <span class={classes[dispatch.statut]}>
              {t.statutsDispatch[dispatch.statut] ?? dispatch.statut}
            </span>
          </li>
        {/each}
      </ul>
    {/if}
  </section>
</main>
