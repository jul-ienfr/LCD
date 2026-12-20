<script lang="ts">
  import { formaterDateHeure, formaterEuros } from "@/lib/i18n/formater";
  import { formaterMessage as tf } from "@/lib/i18n/message";
  import NavSuperAdmin from "@/lib/components/nav-super-admin.svelte";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
  const langue = $derived(data.langue);
  const tNav = $derived(data.tNav);
  const t = $derived(data.t);
  const statuts = $derived(data.statuts);

  const totals = $derived(
    data.situation
      ? [
          [t.totalEspaces, data.situation.totals.tenants],
          [t.totalLogements, data.situation.totals.logements],
          [t.totalReservations, data.situation.totals.reservations],
          [t.totalComptes, data.situation.totals.utilisateurs],
          [t.totalAudits24h, data.situation.totals.audits24h],
          [t.totalReservations30j, data.situation.totals.reservations30j],
          [
            t.totalGmv30j,
            formaterEuros(data.situation.totals.gmv30jCentimes, langue),
          ],
        ]
      : [],
  );

  const dateHeure = {
    format: (d: Date) => formaterDateHeure(d, langue, "short"),
  };

  const libelleEtat = $derived<Record<string, string>>({
    ok: t.etatOk,
    retard: t.etatRetard,
    erreur: t.etatErreur,
    jamais: t.etatJamais,
  });

  const libelleStatutStripe = $derived<Record<string, string>>({
    recu: t.stripeRecu,
    traite: t.stripeTraite,
    ignore: t.stripeIgnore,
    echec: t.stripeEchec,
  });

  const libelleTypeStripe = $derived<Record<string, string>>({
    paiement_reussi: t.stripePaiement,
    litige: t.stripeLitige,
    autre: t.stripeAutre,
  });

  function ageTexte(minutes: number | null): string {
    if (minutes === null) return "—";
    if (minutes < 60) return tf(t.ageMinutes, { minutes });
    const heures = Math.floor(minutes / 60);
    if (heures < 48) return tf(t.ageHeures, { heures });
    return tf(t.ageJours, { jours: Math.floor(heures / 24) });
  }

  function duree(minutes: number): string {
    if (minutes >= 1440) {
      return tf(t.dureeJours, { n: Math.round(minutes / 1440) });
    }
    if (minutes >= 60) {
      return tf(t.dureeHeures, { n: Math.round(minutes / 60) });
    }
    return tf(t.dureeMinutes, { n: minutes });
  }
</script>

<svelte:head>
  <title>{t.titreMeta}</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-6xl space-y-8 px-6 py-10">
  <header class="space-y-4">
    <NavSuperAdmin actif="tenants" libelles={tNav} />
    <div class="ui-entete space-y-2">
      <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">
        {t.surtitre}
      </p>
      <h1 class="text-3xl font-semibold tracking-tight">{t.titre}</h1>
      <p class="text-encre-douce">
        {t.intro}
      </p>
    </div>
  </header>

  <section class="space-y-3" aria-labelledby="alertes-titre">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h2 id="alertes-titre" class="text-lg font-semibold">
        {t.alertesTitre}
        {#if data.alertes.length > 0}
          <span class="ui-badge ui-badge--accent ms-2">
            {data.alertes.length}
          </span>
        {/if}
      </h2>
      {#if !data.canalAlerteConfigure}
        <p class="text-xs text-encre-faine">
          {t.canalNonConfigure}
        </p>
      {/if}
    </div>
    <!-- FR-003 : le canal d'alerte doit être testable, avec preuve de réception. -->
    <form
      method="POST"
      action="?/testerCanal"
      class="flex flex-wrap items-center gap-2"
    >
      <button class="ui-bouton ui-bouton--discret" type="submit">
        {t.testerCanal}
      </button>
      <span class="text-xs text-encre-faine">
        {t.testerCanalAide}
      </span>
    </form>
    {#if data.canalTest}
      <p
        class="ui-carte text-sm"
        role={data.canalTest.envoye ? "status" : "alert"}
        class:ui-alerte--danger={!data.canalTest.envoye}
      >
        {data.canalTest.envoye
          ? t.testEnvoye
          : tf(t.testEchec, {
              raison: data.canalTest.raison ?? t.raisonNonConfigure,
            })}
      </p>
    {/if}
    {#if data.alertes.length === 0}
      <p class="ui-carte text-sm text-encre-douce">
        {t.aucuneAlerte}
      </p>
    {:else}
      <ul class="space-y-2">
        {#each data.alertes as alerte (alerte.id)}
          <li
            class="ui-carte flex flex-wrap items-start justify-between gap-3"
            class:ui-alerte--danger={alerte.severite === "critique"}
            role={alerte.severite === "critique" ? "alert" : "status"}
          >
            <div class="space-y-1">
              <p class="font-medium">
                <span
                  class="ui-badge {alerte.severite === "critique"
                    ? "ui-badge--danger"
                    : ""}"
                >
                  {statuts[alerte.severite] ?? alerte.severite}
                </span>
                {alerte.message}
              </p>
              <p class="text-xs text-encre-faine">
                {alerte.source} · {tf(t.ouverteLe, {
                  date: dateHeure.format(new Date(alerte.ouverteLe)),
                })}
                {#if alerte.runbook}
                  · {tf(t.runbook, { valeur: alerte.runbook })}
                {/if}
              </p>
            </div>
            <form method="POST" action="?/acquitter" class="shrink-0">
              <input type="hidden" name="cle" value={alerte.cle} />
              <button class="ui-bouton ui-bouton--discret" type="submit">
                {t.acquitter}
              </button>
            </form>
          </li>
        {/each}
      </ul>
    {/if}
  </section>

  <section class="space-y-3" aria-labelledby="stripe-titre">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h2 id="stripe-titre" class="text-lg font-semibold">
        {t.stripeTitre}
        {#if data.evenementsStripe.some((e) => e.statut === "echec")}
          <span class="ui-badge ui-badge--danger ms-2">
            {tf(t.stripeEchecsBadge, {
              n: data.evenementsStripe.filter((e) => e.statut === "echec")
                .length,
            })}
          </span>
        {/if}
      </h2>
    </div>
    <p class="text-sm text-encre-douce">
      {t.stripeIntro}
    </p>
    {#if data.evenementsStripe.length === 0}
      <p class="ui-carte text-sm text-encre-douce">
        {t.aucunStripe}
      </p>
    {:else}
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <div role="region" tabindex="0" aria-label={t.tableauStripe} class="overflow-x-auto rounded-carte border border-bordure bg-surface">
        <table class="w-full min-w-[760px] text-start text-sm">
          <thead class="border-b border-bordure text-xs uppercase tracking-wide text-encre-faine">
            <tr>
              <th class="p-4">{t.colEvenement}</th>
              <th class="p-4">{t.colStatut}</th>
              <th class="p-4">{t.colRecu}</th>
              <th class="p-4">{t.colDetail}</th>
              <th class="p-4 text-end">{t.colAction}</th>
            </tr>
          </thead>
          <tbody>
            {#each data.evenementsStripe as evenement (evenement.evenementId)}
              <tr class="border-b border-bordure last:border-0">
                <td class="p-4">
                  <span class="font-medium">
                    {libelleTypeStripe[evenement.type] ?? evenement.type}
                  </span>
                  <br />
                  <span class="text-xs text-encre-faine">
                    {evenement.evenementId}
                    {#if evenement.objetId}
                      · {evenement.objetId}
                    {/if}
                  </span>
                </td>
                <td class="p-4">
                  <span
                    class="ui-badge {evenement.statut === "echec"
                      ? "ui-badge--danger"
                      : evenement.statut === "traite"
                        ? "ui-badge--accent"
                        : ""}"
                  >
                    {libelleStatutStripe[evenement.statut] ?? evenement.statut}
                  </span>
                </td>
                <td class="p-4">
                  {dateHeure.format(new Date(evenement.recuLe))}
                  {#if evenement.tentatives > 1}
                    <br />
                    <span class="text-xs text-encre-faine">
                      {tf(t.tentatives, { n: evenement.tentatives })}
                    </span>
                  {/if}
                </td>
                <td class="p-4">
                  {#if evenement.erreur}
                    <span class="text-xs text-danger">{evenement.erreur}</span>
                  {:else if evenement.rejoueLe}
                    <span class="text-xs text-encre-faine">
                      {tf(t.rejoueLe, {
                        date: dateHeure.format(new Date(evenement.rejoueLe)),
                      })}
                    </span>
                  {:else}
                    <span class="text-encre-faine">—</span>
                  {/if}
                </td>
                <td class="p-4 text-end">
                  {#if evenement.statut === "echec" || evenement.statut === "recu"}
                    <div class="flex flex-wrap justify-end gap-2">
                      <form method="POST" action="?/rejouer">
                        <input
                          type="hidden"
                          name="evenementId"
                          value={evenement.evenementId}
                        />
                        <button class="ui-bouton ui-bouton--discret" type="submit">
                          {t.rejouer}
                        </button>
                      </form>
                      <form method="POST" action="?/ignorerEvenement">
                        <input
                          type="hidden"
                          name="evenementId"
                          value={evenement.evenementId}
                        />
                        <button class="ui-bouton ui-bouton--discret" type="submit">
                          {t.ignorer}
                        </button>
                      </form>
                    </div>
                  {:else}
                    <span class="text-encre-faine">—</span>
                  {/if}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  </section>

  <section class="space-y-3" aria-labelledby="taches-titre">
    <h2 id="taches-titre" class="text-lg font-semibold">
      {t.tachesTitre}
    </h2>
    <p class="text-sm text-encre-douce">
      {t.tachesIntro}
    </p>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div role="region" tabindex="0" aria-label={t.tableauTaches} class="overflow-x-auto rounded-carte border border-bordure bg-surface">
      <table class="w-full min-w-[720px] text-start text-sm">
        <thead class="border-b border-bordure text-xs uppercase tracking-wide text-encre-faine">
          <tr>
            <th class="p-4">{t.colTache}</th>
            <th class="p-4">{t.colEtat}</th>
            <th class="p-4">{t.colDerniereExecution}</th>
            <th class="p-4 text-end">{t.colCadence}</th>
            <th class="p-4 text-end">{t.colSeuilAbsence}</th>
          </tr>
        </thead>
        <tbody>
          {#each data.taches as tache (tache.nom)}
            <tr class="border-b border-bordure last:border-0">
              <td class="p-4">
                <a class="font-medium underline" href={`/supervision/taches/${tache.nom}`}>
                  {tache.libelle}
                </a>
                {#if tache.critique}
                  <span class="ui-badge ms-2">{t.critique}</span>
                {/if}
                <br />
                <span class="text-xs text-encre-faine">{tache.nom}</span>
              </td>
              <td class="p-4">
                <span
                  class="ui-badge {tache.etat === "erreur"
                    ? "ui-badge--danger"
                    : tache.etat === "ok"
                      ? "ui-badge--accent"
                      : ""}"
                >
                  {libelleEtat[tache.etat] ?? tache.etat}
                </span>
              </td>
              <td class="p-4">
                {#if tache.derniereExecution}
                  {ageTexte(tache.ageMinutes)}
                  <br />
                  <span class="text-xs text-encre-faine">
                    {dateHeure.format(new Date(tache.derniereExecution))}
                    {#if tache.dernierStatut}
                      · {tache.dernierStatut}
                    {/if}
                  </span>
                {:else}
                  <span class="text-encre-faine">{t.aucuneExecution}</span>
                {/if}
              </td>
              <td class="p-4 text-end tabular-nums">
                {duree(tache.cadenceMinutes)}
              </td>
              <td class="p-4 text-end tabular-nums">
                {duree(tache.seuilMinutes)}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  </section>

  {#if !data.situation}
    <p role="alert" class="ui-alerte ui-alerte--danger">
      {t.ownerAbsent}
    </p>
  {:else}
    <dl class="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {#each totals as [libelle, valeur] (libelle)}
        <div class="ui-carte">
          <dt class="text-xs uppercase tracking-wide text-encre-faine">
            {libelle}
          </dt>
          <dd class="text-2xl font-semibold tabular-nums">{valeur}</dd>
        </div>
      {/each}
    </dl>

    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div role="region" tabindex="0" aria-label={tNav.tableauDefilant}  class="overflow-x-auto rounded-carte border border-bordure bg-surface">
      <table class="w-full min-w-[760px] text-start text-sm">
        <thead class="border-b border-bordure text-xs uppercase tracking-wide text-encre-faine">
          <tr>
            <th class="p-4">{t.colEspace}</th>
            <th class="p-4">{t.colStatut}</th>
            <th class="p-4 text-end">{t.colLogements}</th>
            <th class="p-4 text-end">{t.colReservations}</th>
            <th class="p-4 text-end">{t.colResa30j}</th>
            <th class="p-4 text-end">{t.colGmv30j}</th>
            <th class="p-4 text-end">{t.colComptes}</th>
            <th class="p-4 text-end">{t.colModules}</th>
            <th class="p-4 text-end">{t.colAudits24h}</th>
            <th class="p-4">{t.colJournal}</th>
          </tr>
        </thead>
        <tbody>
          {#each data.situation.lignes as ligne (ligne.tenantId)}
            <tr class="border-b border-bordure last:border-0">
              <td class="p-4">
                <span class="font-medium">{ligne.nom}</span>
                <br />
                <span class="text-xs text-encre-faine">{ligne.slug}</span>
              </td>
              <td class="p-4">{statuts[ligne.statut] ?? ligne.statut}</td>
              <td class="p-4 text-end tabular-nums">{ligne.logements}</td>
              <td class="p-4 text-end tabular-nums">{ligne.reservations}</td>
              <td class="p-4 text-end tabular-nums">{ligne.reservations30j}</td>
              <td class="p-4 text-end tabular-nums">{formaterEuros(ligne.gmv30jCentimes, langue)}</td>
              <td class="p-4 text-end tabular-nums">{ligne.utilisateurs}</td>
              <td class="p-4 text-end tabular-nums">{ligne.modulesActifs}/7</td>
              <td class="p-4 text-end tabular-nums">{ligne.audits24h}</td>
              <td class="p-4">
                <a
                  class="ui-lien-action"
                  href={`/journal?tenant=${ligne.tenantId}`}
                >
                  {t.consulter}
                </a>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}

  <section class="grid gap-4 md:grid-cols-2">
    <a class="ui-carte space-y-2 transition hover:border-accent" href="/supervision/apparence">
      <span class="ui-badge ui-badge--accent">{t.badgeGlobal}</span>
      <h2 class="text-lg font-semibold">{t.carteApparenceTitre}</h2>
      <p class="text-sm text-encre-douce">
        {t.carteApparenceTexte}
      </p>
    </a>
    <a class="ui-carte ui-carte--liee space-y-2" href="/supervision/assistant">
      <span class="ui-badge ui-badge--accent">{t.badgeAssistant}</span>
      <h2 class="text-lg font-semibold">{t.carteAssistantTitre}</h2>
      <p class="text-sm text-encre-douce">
        {t.carteAssistantTexte}
      </p>
    </a>
    <a class="ui-carte ui-carte--liee space-y-2" href="/supervision/fournisseurs">
      <span class="ui-badge ui-badge--accent">{t.badgeChannel}</span>
      <h2 class="text-lg font-semibold">{t.carteFournisseursTitre}</h2>
      <p class="text-sm text-encre-douce">
        {t.carteFournisseursTexte}
      </p>
    </a>
    <a class="ui-carte ui-carte--liee space-y-2" href="/supervision/whatsapp">
      <span class="ui-badge ui-badge--accent">{t.badgeInbox}</span>
      <h2 class="text-lg font-semibold">{t.carteWhatsappTitre}</h2>
      <p class="text-sm text-encre-douce">
        {t.carteWhatsappTexte}
      </p>
    </a>
    <a class="ui-carte ui-carte--liee space-y-2" href="/journal">
      <span class="ui-badge">{t.badgeAudit}</span>
      <h2 class="text-lg font-semibold">{t.carteJournalTitre}</h2>
      <p class="text-sm text-encre-douce">
        {t.carteJournalTexte}
      </p>
    </a>
    <a class="ui-carte ui-carte--liee space-y-2" href="/api/exports/tenant">
      <span class="ui-badge">{t.badgeDonnees}</span>
      <h2 class="text-lg font-semibold">{t.carteExportTitre}</h2>
      <p class="text-sm text-encre-douce">
        {t.carteExportTexte}
      </p>
    </a>
  </section>

  <section class="space-y-3">
    <h2 class="text-lg font-semibold">{t.santeTitre}</h2>
    <div class="grid gap-3 md:grid-cols-3">
      <article class="ui-carte space-y-2">
        <div class="flex items-center justify-between gap-2">
          <h3 class="font-semibold">{t.santeDisque}</h3>
          <span class:ui-badge--accent={data.sante.disque.ok} class="ui-badge">
            {data.sante.disque.ok ? t.santeOk : t.santeAlerte}
          </span>
        </div>
        <p class="text-sm text-encre-douce">
          {#if data.sante.disque.libreGo !== null}
            {tf(t.disqueLibre, {
              libre: data.sante.disque.libreGo,
              total: data.sante.disque.totalGo,
            })}
          {:else}
            {t.disqueIndisponible}
          {/if}
        </p>
        <p class="text-xs text-encre-faine">
          {tf(t.seuilDisque, {
            seuil: data.sante.disque.seuilGo,
            chemin: data.sante.disque.chemin,
          })}
        </p>
        {#if data.sante.disque.erreur}
          <p class="text-xs text-danger">{data.sante.disque.erreur}</p>
        {/if}
      </article>

      <article class="ui-carte space-y-2">
        <div class="flex items-center justify-between gap-2">
          <h3 class="font-semibold">{t.santeTls}</h3>
          <span class:ui-badge--accent={data.sante.tls.ok} class="ui-badge">
            {data.sante.tls.ok ? t.santeOk : t.santeAlerte}
          </span>
        </div>
        <p class="text-sm text-encre-douce">
          {#if data.sante.tls.joursRestants !== null}
            {tf(t.tlsExpire, { jours: data.sante.tls.joursRestants })}
          {:else}
            {t.tlsNonVerifie}
          {/if}
        </p>
        <p class="text-xs text-encre-faine">
          {tf(t.seuilTls, {
            jours: data.sante.tls.seuilJours,
            hote: data.sante.tls.hote ?? "—",
          })}
        </p>
        {#if data.sante.tls.erreur}
          <p class="text-xs text-encre-faine">{data.sante.tls.erreur}</p>
        {/if}
      </article>

      <article class="ui-carte space-y-2">
        <div class="flex items-center justify-between gap-2">
          <h3 class="font-semibold">{t.santeBox}</h3>
          <span class:ui-badge--accent={data.sante.box.ok} class="ui-badge">
            {data.sante.box.ok ? t.santeOk : t.santeAlerte}
          </span>
        </div>
        <p class="text-sm text-encre-douce">
          {#if data.sante.box.configure && data.sante.box.ageMinutes !== null}
            {tf(t.heartbeatDernier, { minutes: data.sante.box.ageMinutes })}
          {:else}
            {t.heartbeatAucun}
          {/if}
        </p>
        <p class="text-xs text-encre-faine">
          {tf(t.seuilHeartbeat, { minutes: data.sante.box.seuilMinutes })} ·
          <code>POST /api/box/heartbeat</code>
        </p>
      </article>
    </div>
  </section>

  <section class="ui-carte space-y-3" aria-labelledby="seuils-titre">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h2 id="seuils-titre" class="text-lg font-semibold">
        {t.seuilsTitre}
      </h2>
      <p class="text-xs text-encre-faine">
        {t.seuilsIntro}
      </p>
    </div>
    {#if data.seuilsEtat === "ok"}
      <p class="ui-alerte ui-alerte--succes" role="status">
        {t.seuilsEnregistres}
      </p>
    {:else if data.seuilsEtat === "echec"}
      <p class="ui-alerte ui-alerte--danger" role="alert">
        {t.enregistrementImpossible}
      </p>
    {/if}
    <form method="POST" action="?/seuils" class="grid gap-3 md:grid-cols-4">
      <label class="space-y-1 text-sm">
        <span class="font-medium">{t.champDisque}</span>
        <input
          class="ui-champ"
          type="number"
          name="disqueGo"
          min="0"
          max="10000"
          step="1"
          value={data.seuilsAlerte?.disqueGo ?? ""}
        />
      </label>
      <label class="space-y-1 text-sm">
        <span class="font-medium">{t.champTls}</span>
        <input
          class="ui-champ"
          type="number"
          name="tlsJours"
          min="1"
          max="365"
          step="1"
          value={data.seuilsAlerte?.tlsJours ?? ""}
        />
      </label>
      <label class="space-y-1 text-sm">
        <span class="font-medium">{t.champHeartbeat}</span>
        <input
          class="ui-champ"
          type="number"
          name="heartbeatBoxMinutes"
          min="1"
          max="10080"
          step="1"
          value={data.seuilsAlerte?.heartbeatBoxMinutes ?? ""}
        />
      </label>
      <label class="space-y-1 text-sm">
        <span class="font-medium">{t.champRenotification}</span>
        <input
          class="ui-champ"
          type="number"
          name="notificationDelaiMinutes"
          min="1"
          max="10080"
          step="1"
          value={data.seuilsAlerte?.notificationDelaiMinutes ?? ""}
        />
      </label>
      <div class="md:col-span-4 space-y-2 border-t border-bordure pt-3">
        <p class="text-sm font-medium">{t.cadencesTitre}</p>
        <p class="text-xs text-encre-faine">
          {t.cadencesAide}
        </p>
        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {#each data.taches as tache (tache.nom)}
            <label class="space-y-1 text-sm">
              <span class="text-xs text-encre-douce">{tache.libelle}</span>
              <input
                class="ui-champ"
                type="number"
                name={`cadence.${tache.nom}`}
                min="1"
                max="43200"
                step="1"
                value={tache.cadenceMinutes}
              />
            </label>
          {/each}
        </div>
      </div>
      <div class="md:col-span-4">
        <button class="ui-bouton ui-bouton--primaire" type="submit">
          {t.enregistrerSeuils}
        </button>
      </div>
    </form>
  </section>

  <section class="ui-carte space-y-3" aria-labelledby="escalade-titre">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h2 id="escalade-titre" class="text-lg font-semibold">
        {t.escaladeTitre}
      </h2>
      <p class="text-xs text-encre-faine">
        {t.escaladeNote}
      </p>
    </div>
    {#if data.escaladeEtat === "ok"}
      <p class="ui-alerte ui-alerte--succes" role="status">
        {t.escaladeEnregistrees}
      </p>
    {:else if data.escaladeEtat === "echec"}
      <p class="ui-alerte ui-alerte--danger" role="alert">
        {t.enregistrementImpossible}
      </p>
    {/if}
    <form method="POST" action="?/escalade" class="grid gap-3 md:grid-cols-4">
      <label class="space-y-1 text-sm">
        <span class="font-medium">{t.champDelai}</span>
        <input
          class="ui-champ"
          type="number"
          name="delaiPremiereReponseMinutes"
          min="0"
          max="525600"
          step="1"
          value={data.reglesEscalade?.delaiPremiereReponseMinutes ?? ""}
        />
        <span class="text-xs text-encre-faine">{t.delaiZero}</span>
      </label>
      <label class="space-y-1 text-sm md:col-span-3">
        <span class="font-medium">{t.champMotsCles}</span>
        <input
          class="ui-champ"
          type="text"
          name="motsClesUrgence"
          value={data.reglesEscalade?.motsClesUrgence ?? ""}
        />
        <span class="text-xs text-encre-faine">
          {t.motsClesAide}
        </span>
      </label>
      <div class="md:col-span-4">
        <button class="ui-bouton ui-bouton--primaire" type="submit">
          {t.enregistrerEscalade}
        </button>
      </div>
    </form>
  </section>

  <section class="ui-carte space-y-3">
    <h2 class="text-lg font-semibold">{t.publicationsTitre}</h2>
    {#if data.versions.length === 0}
      <p class="text-sm text-encre-douce">{t.aucunePublication}</p>
    {:else}
      <ul class="space-y-2 text-sm">
        {#each data.versions as version (version.id)}
          <li class="flex flex-wrap items-center justify-between gap-2 border-b border-bordure pb-2 last:border-0">
            <span>{tf(t.versionLabel, {
                numero: version.version,
                statut: statuts[version.statut] ?? version.statut,
              })}</span>
            <span class="text-xs text-encre-faine">
              {version.publieLe
                ? formaterDateHeure(new Date(version.publieLe), langue, "short")
                : "—"}
            </span>
          </li>
        {/each}
      </ul>
    {/if}
  </section>
</main>
