
  <script lang="ts">
  import { formaterMessage as tf } from "@/lib/i18n/message";
  import type { PageData } from "./$types";
  
  let { data }: { data: PageData } = $props();

  const t = $derived(data.t);
</script>

<svelte:head>
  <title>{t.titrePage}</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-5xl space-y-8 px-6 py-10">
  <header class="ui-entete space-y-2">
    <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">
      {t.titrePage}
    </p>
    <h1 class="text-3xl font-semibold tracking-tight">{tf(t.titre, { mois: data.date }, data.langue)}</h1>
    <a class="ui-lien-action" href="/hote/missions">← {t.retour}</a>
  </header>

  <section class="ui-carte space-y-3">
    <form class="flex flex-wrap items-end gap-3" method="GET" action="/hote/missions/tournee">
      <label class="space-y-1">
        <span class="ui-label">{t.filtre}</span>
        <select class="ui-champ py-2" name="prestataire">
          <option value="" selected={data.prestataire === ""}>{t.tous}</option>
          {#each data.prestataires as prestataire (prestataire.id)}
            <option value={prestataire.id} selected={data.prestataire === prestataire.id}>
              {prestataire.name}
            </option>
          {/each}
        </select>
      </label>
      <label class="space-y-1">
        <span class="ui-label">{t.titrePage}</span>
        <input class="ui-champ py-2" type="date" name="date" value={data.date} required />
      </label>
      <button class="ui-bouton ui-bouton--secondaire ui-bouton--petit" type="submit">
        {t.afficher}
      </button>
    </form>
    <p class="text-sm text-encre-douce">{t.aide}</p>
  </section>

  {#if data.etapes.length === 0}
    <p class="ui-carte text-encre-douce">{t.aucune}</p>
  {:else}
    <section class="ui-carte space-y-3" aria-label={tf(t.titre, { mois: data.date }, data.langue)}>
      <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-encre-douce">
        <span>{tf(t.fin, { heure: data.fin }, data.langue)}</span>
        <span>{tf(t.totalTrajet, { minutes: data.trajetTotalMinutes }, data.langue)}</span>
        {#if data.enRetard > 0}
          <span class="ui-badge ui-badge--danger">{t.retard} : {data.enRetard}</span>
        {/if}
      </div>

      <ol class="space-y-3">
        {#each data.etapes as etape (etape.id)}
          <li class="rounded-carte border border-bordure p-3">
            <div class="flex flex-wrap items-start justify-between gap-2">
              <div class="space-y-1">
                <p class="text-xs uppercase tracking-wide text-encre-faine">
                  {tf(t.ordre, { n: etape.ordre }, data.langue)} · {etape.type}
                </p>
                <p class="font-medium">
                  {etape.logementNom} ({etape.logementCode})
                  <span class="font-normal text-encre-douce">· {etape.ref}</span>
                </p>
                <p class="text-sm text-encre-douce">
                  {#if etape.zoneNom}{etape.zoneNom} · {/if}{etape.adresse ?? "—"}
                </p>
                <p class="text-sm text-encre-douce">{etape.prestataire}</p>
              </div>
              <div class="space-y-1 text-end text-sm">
                <p><span class="text-encre-faine">{t.arrivee}</span> {etape.arrivee}</p>
                <p><span class="text-encre-faine">{t.depart}</span> {etape.depart}</p>
                <p class="text-encre-faine">{tf(t.trajet, { minutes: etape.trajetMinutes }, data.langue)}</p>
                {#if etape.enRetard}
                  <p class="ui-badge ui-badge--danger">{t.retard}</p>
                {/if}
              </div>
            </div>
          </li>
        {/each}
      </ol>
    </section>
  {/if}
</main>
