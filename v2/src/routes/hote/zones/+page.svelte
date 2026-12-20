<script lang="ts">
  import PageEntete from "@/lib/components/ui/page-entete.svelte";
  import ConfirmationAction from "@/lib/components/ui/confirmation-action.svelte";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
  const t = $derived(data.t);
</script>

<svelte:head>
  <title>{t.titrePage}</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-6xl space-y-8 px-6 py-12">
  <PageEntete
    surtitre={t.espace}
    titre={t.titre}
    description={t.description}
  />

  {#if data.ok === "enregistre"}
    <p role="status" class="ui-alerte ui-alerte--ok">{t.okEnregistre}</p>
  {:else if data.ok === "supprime"}
    <p role="status" class="ui-alerte ui-alerte--ok">{t.okSupprime}</p>
  {/if}
  {#if data.erreur}
    <p class="ui-alerte ui-alerte--danger" role="alert">
      {data.erreur === "inattendu" ? t.erreur : data.erreur}
    </p>
  {/if}

  <section class="ui-carte space-y-4">
    <h2 class="text-lg font-semibold">{t.formulaireTitre}</h2>
    <form class="space-y-3" method="POST" action="?/creer">
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label class="space-y-2">
          <span class="ui-label">{t.nom}</span>
          <input class="ui-champ" name="nom" maxlength="80" required />
        </label>
        <label class="space-y-2">
          <span class="ui-label">{t.couleur}</span>
          <input
            class="ui-champ h-11"
            type="color"
            name="couleur"
            value="#2563eb"
          />
        </label>
        <label class="space-y-2 sm:col-span-2">
          <span class="ui-label">{t.descriptionChamp}</span>
          <input class="ui-champ" name="description" maxlength="500" />
        </label>
      </div>
      <button class="ui-bouton ui-bouton--primaire" type="submit">
        {t.enregistrer}
      </button>
    </form>
  </section>

  <section class="space-y-3">
    <h2 class="text-lg font-semibold">{t.listeTitre}</h2>
    {#if data.zones.length === 0}
      <p class="rounded-2xl border border-dashed border-bordure p-6 text-encre-douce">
        {t.aucune}
      </p>
    {:else}
      <div class="overflow-x-auto rounded-2xl border border-bordure bg-surface">
        <table class="ui-tableau min-w-[640px]">
          <thead>
            <tr>
              <th>{t.colNom}</th>
              <th>{t.colCouleur}</th>
              <th>{t.colDescription}</th>
              <th>{t.colLogements}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {#each data.zones as zone (zone.id)}
              <tr>
                <td class="font-medium">{zone.nom}</td>
                <td>
                  {#if zone.couleur}
                    <span
                      class="inline-flex items-center gap-2 text-xs"
                    >
                      <span
                        class="inline-block size-4 rounded-full border border-bordure"
                        style={`background-color: ${zone.couleur}`}
                      ></span>
                      {zone.couleur}
                    </span>
                  {:else}
                    <span class="text-xs text-encre-faine">—</span>
                  {/if}
                </td>
                <td class="text-sm text-encre-douce">{zone.description ?? "—"}</td>
                <td>{zone.logements}</td>
                <td>
                  <ConfirmationAction
                    langue={data.langue}
                    action="supprimer"
                    cible={zone.id}
                    libelle={t.supprimer}
                    champs={{ id: zone.id }}
                    retour="/hote/zones"
                  />
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  </section>

  <section class="space-y-3">
    <h2 class="text-lg font-semibold">{t.assignationTitre}</h2>
    {#if data.logements.length === 0}
      <p class="rounded-2xl border border-dashed border-bordure p-6 text-encre-douce">
        —
      </p>
    {:else}
      <div class="overflow-x-auto rounded-2xl border border-bordure bg-surface">
        <table class="ui-tableau min-w-[520px]">
          <thead>
            <tr>
              <th>{t.colLogement}</th>
              <th>{t.colZone}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {#each data.logements as logement (logement.id)}
              <tr>
                <td>
                  <span class="font-medium">{logement.nom}</span>
                  <span class="ms-2 text-xs text-encre-faine">{logement.code}</span>
                </td>
                <td>
                  <form
                    class="flex items-center gap-2"
                    method="POST"
                    action="?/assigner"
                  >
                    <input type="hidden" name="logementId" value={logement.id} />
                    <select
                      class="ui-champ"
                      name="zoneId"
                      aria-label={`${t.colZone} — ${logement.nom}`}
                    >
                      <option value="" selected={logement.zoneId === null}>
                        {t.sansZone}
                      </option>
                      {#each data.zones as zone (zone.id)}
                        <option
                          value={zone.id}
                          selected={zone.id === logement.zoneId}
                        >
                          {zone.nom}
                        </option>
                      {/each}
                    </select>
                    <button
                      class="ui-bouton ui-bouton--secondaire ui-bouton--petit"
                      type="submit"
                    >
                      {t.enregistrerLogement}
                    </button>
                  </form>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  </section>
</main>
