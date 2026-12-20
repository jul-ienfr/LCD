<script lang="ts">
  import { formaterDateHeure } from "@/lib/i18n/formater";
  import { formaterMessage as tf } from "@/lib/i18n/message";
  import NavSuperAdmin from "@/lib/components/nav-super-admin.svelte";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
  const langue = $derived(data.langue);
  const t = $derived(data.t);

  const libelleEtat = $derived<Record<string, string>>({
    ok: t.etatOk,
    retard: t.etatRetard,
    erreur: t.etatErreur,
    jamais: t.etatJamais,
  });

  const libelleStatut = $derived<Record<string, string>>({
    en_cours: t.statutEnCours,
    ok: t.statutOk,
    ignore: t.statutIgnore,
    erreur: t.statutErreur,
  });

  const dateHeure = {
    format: (d: Date) => formaterDateHeure(d, langue, "medium"),
  };

  function ageTexte(minutes: number | null): string {
    if (minutes === null) return "—";
    if (minutes < 60) return tf(t.ageMinutes, { minutes });
    const heures = Math.floor(minutes / 60);
    if (heures < 48) return tf(t.ageHeures, { heures });
    return tf(t.ageJours, { jours: Math.floor(heures / 24) });
  }

  function dureeTexte(debut: string, fin: string | null): string {
    if (!fin) return "—";
    const ms = new Date(fin).getTime() - new Date(debut).getTime();
    if (!Number.isFinite(ms) || ms < 0) return "—";
    if (ms < 1000) return `${ms} ms`;
    if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`;
    return tf(t.dureeMinutes, { n: Math.round(ms / 60_000) });
  }
</script>

<svelte:head>
  <title>{tf(t.titreMeta, { tache: data.tache.libelle })}</title>
</svelte:head>

<main id="contenu" class="mx-auto flex w-full max-w-6xl flex-col gap-6 px-6 py-12">
  <NavSuperAdmin actif="tenants" libelles={data.tNav} />

  <header class="space-y-2">
    <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">
      {t.surtitre}
    </p>
    <h1 class="text-3xl font-semibold tracking-tight">{data.tache.libelle}</h1>
    <p class="text-encre-douce">
      {t.introAvant} <code>{data.tache.nom}</code>{t.introApres}
    </p>
    <p class="text-sm">
      <a class="inline-flex min-h-11 items-center underline" href="/supervision">
        {t.retourTaches}
      </a>
    </p>
  </header>

  <section class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
    <div class="ui-carte">
      <p class="text-sm text-encre-faine">{t.etat}</p>
      <p class="mt-1 text-xl font-semibold">
        {data.sante ? (libelleEtat[data.sante.etat] ?? data.sante.etat) : "—"}
      </p>
      {#if data.sante?.ageMinutes !== null && data.sante}
        <p class="text-xs text-encre-faine">{ageTexte(data.sante.ageMinutes)}</p>
      {/if}
    </div>
    <div class="ui-carte">
      <p class="text-sm text-encre-faine">{t.cadence}</p>
      <p class="mt-1 text-xl font-semibold tabular-nums">
        {data.tache.cadenceMinutes >= 1440
          ? tf(t.dureeJours, { n: Math.round(data.tache.cadenceMinutes / 1440) })
          : data.tache.cadenceMinutes >= 60
            ? tf(t.dureeHeures, { n: Math.round(data.tache.cadenceMinutes / 60) })
            : tf(t.dureeMinutes, { n: data.tache.cadenceMinutes })}
      </p>
      <p class="text-xs text-encre-faine">
        {tf(t.seuilAbsence, {
          valeur: data.sante
            ? data.sante.seuilMinutes >= 1440
              ? tf(t.dureeJours, { n: Math.round(data.sante.seuilMinutes / 1440) })
              : tf(t.dureeMinutes, { n: data.sante.seuilMinutes })
            : "—",
        })}
      </p>
    </div>
    <div class="ui-carte">
      <p class="text-sm text-encre-faine">{t.declencheur}</p>
      <p class="mt-1 font-mono text-sm">
        {data.tache.route ?? t.scriptHorsHttp}
      </p>
      <p class="text-xs text-encre-faine">
        {data.tache.critique ? t.tacheCritique : t.tacheNonCritique}
      </p>
    </div>
    <div class="ui-carte">
      <p class="text-sm text-encre-faine">{t.runbook}</p>
      <p class="mt-1 text-sm">{data.tache.runbook}</p>
    </div>
  </section>

  {#if data.indisponible}
    <p role="status" class="ui-alerte ui-alerte--alerte">
      {t.indisponible}
    </p>
  {:else if data.executions.length === 0}
    <p class="rounded-2xl border border-dashed border-bordure p-6 text-encre-douce">
      {t.aucuneExecution}
    </p>
  {:else}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div
      role="region"
      tabindex="0"
      aria-label={t.historique}
      class="overflow-x-auto rounded-2xl border border-bordure bg-surface"
    >
      <table class="ui-tableau min-w-[900px]">
        <thead>
          <tr>
            <th>{t.colDebut}</th>
            <th>{t.colDuree}</th>
            <th>{t.colStatut}</th>
            <th>{t.colDeclencheur}</th>
            <th>{t.colCompteurs}</th>
            <th>{t.colErreur}</th>
            <th>{t.colRequete}</th>
          </tr>
        </thead>
        <tbody>
          {#each data.executions as execution (execution.id)}
            <tr class="align-top">
              <td class="whitespace-nowrap tabular-nums">
                {dateHeure.format(new Date(execution.debut))}
              </td>
              <td class="whitespace-nowrap tabular-nums">
                {dureeTexte(execution.debut, execution.fin)}
              </td>
              <td>
                <span
                  class="ui-badge {execution.statut === "erreur"
                    ? "ui-badge--danger"
                    : execution.statut === "ok"
                      ? "ui-badge--accent"
                      : ""}"
                >
                  {libelleStatut[execution.statut] ?? execution.statut}
                </span>
              </td>
              <td class="font-mono text-xs">{execution.declencheur}</td>
              <td class="font-mono text-xs">
                {execution.compteursTexte ?? "—"}
              </td>
              <td class="max-w-md text-xs text-danger">
                {execution.erreur ?? "—"}
              </td>
              <td class="whitespace-nowrap font-mono text-xs text-encre-faine">
                {#if execution.requestId}
                  <a
                    class="underline"
                    href={`/supervision/journaux?requestId=${encodeURIComponent(execution.requestId)}`}
                    >{execution.requestId}</a
                  >
                {:else}
                  —
                {/if}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</main>
