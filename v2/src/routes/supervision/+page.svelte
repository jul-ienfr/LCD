<script lang="ts">
  import NavSuperAdmin from "@/lib/components/nav-super-admin.svelte";
  import type { PageData } from "./$types";
  import { traductionsNavigation } from "@/lib/i18n-nav";
  import { traductionsStatuts } from "@/lib/i18n-statuts";

  let { data }: { data: PageData } = $props();
  const tNav = $derived(traductionsNavigation(data.langue));
  const statuts = $derived(traductionsStatuts(data.langue));

  const totals = $derived(
    data.situation
      ? [
          ["Espaces", data.situation.totals.tenants],
          ["Logements", data.situation.totals.logements],
          ["Réservations", data.situation.totals.reservations],
          ["Comptes actifs", data.situation.totals.utilisateurs],
          ["Audits 24 h", data.situation.totals.audits24h],
        ]
      : [],
  );

  const dateHeure = new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "short",
    timeStyle: "short",
  });

  const libelleEtat: Record<string, string> = {
    ok: "OK",
    retard: "En retard",
    erreur: "En échec",
    jamais: "Jamais exécutée",
  };

  const libelleStatutStripe: Record<string, string> = {
    recu: "Reçu",
    traite: "Traité",
    ignore: "Ignoré",
    echec: "En échec",
  };

  const libelleTypeStripe: Record<string, string> = {
    paiement_reussi: "Paiement",
    litige: "Litige",
    autre: "Autre",
  };

  function ageTexte(minutes: number | null): string {
    if (minutes === null) return "—";
    if (minutes < 60) return `il y a ${minutes} min`;
    const heures = Math.floor(minutes / 60);
    if (heures < 48) return `il y a ${heures} h`;
    return `il y a ${Math.floor(heures / 24)} j`;
  }
</script>

<svelte:head>
  <title>Supervision — LCD Parc</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-6xl space-y-8 px-6 py-10">
  <header class="space-y-4">
    <NavSuperAdmin actif="tenants" />
    <div class="ui-entete space-y-2">
      <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">
        Plateforme
      </p>
      <h1 class="text-3xl font-semibold tracking-tight">Supervision</h1>
      <p class="text-encre-douce">
        Vue agrégée, lecture seule, de tous les espaces. Réservée aux
        super-administrateurs et à l’allowlist d’exploitation.
      </p>
    </div>
  </header>

  <section class="space-y-3" aria-labelledby="alertes-titre">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h2 id="alertes-titre" class="text-lg font-semibold">
        Alertes d’exploitation
        {#if data.alertes.length > 0}
          <span class="ui-badge ui-badge--accent ml-2">
            {data.alertes.length}
          </span>
        {/if}
      </h2>
      {#if !data.canalAlerteConfigure}
        <p class="text-xs text-encre-faine">
          Canal email non configuré (<code>ALERTE_EMAIL</code>) : les alertes
          restent visibles ici mais ne sont pas notifiées.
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
        Tester le canal d’alerte
      </button>
      <span class="text-xs text-encre-faine">
        Envoie un message de test à <code>ALERTE_EMAIL</code> et consigne le
        résultat.
      </span>
    </form>
    {#if data.canalTest}
      <p
        class="ui-carte text-sm"
        role={data.canalTest.envoye ? "status" : "alert"}
        class:ui-alerte--danger={!data.canalTest.envoye}
      >
        {data.canalTest.envoye
          ? "Message de test envoyé : vérifiez la boîte du destinataire."
          : `Envoi impossible : ${data.canalTest.raison ?? "canal non configuré"}.`}
      </p>
    {/if}
    {#if data.alertes.length === 0}
      <p class="ui-carte text-sm text-encre-douce">
        Aucune alerte ouverte. Les tâches planifiées, le disque, le
        certificat et la box sont surveillés automatiquement.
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
                {alerte.source} · ouverte le
                {dateHeure.format(new Date(alerte.ouverteLe))}
                {#if alerte.runbook}
                  · runbook : {alerte.runbook}
                {/if}
              </p>
            </div>
            <form method="POST" action="?/acquitter" class="shrink-0">
              <input type="hidden" name="cle" value={alerte.cle} />
              <button class="ui-bouton ui-bouton--discret" type="submit">
                Acquitter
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
        Événements Stripe
        {#if data.evenementsStripe.some((e) => e.statut === "echec")}
          <span class="ui-badge ui-badge--danger ml-2">
            {data.evenementsStripe.filter((e) => e.statut === "echec").length}
            en échec
          </span>
        {/if}
      </h2>
    </div>
    <p class="text-sm text-encre-douce">
      Chaque webhook Stripe est tracé par son identifiant. Un échec se rejoue
      ici après correction de la cause ; l’alerte correspondante se referme
      au contrôle suivant.
    </p>
    {#if data.evenementsStripe.length === 0}
      <p class="ui-carte text-sm text-encre-douce">
        Aucun événement Stripe reçu.
      </p>
    {:else}
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <div role="region" tabindex="0" aria-label="Tableau des événements Stripe" class="overflow-x-auto rounded-carte border border-bordure bg-surface">
        <table class="w-full min-w-[760px] text-left text-sm">
          <thead class="border-b border-bordure text-xs uppercase tracking-wide text-encre-faine">
            <tr>
              <th class="p-4">Événement</th>
              <th class="p-4">Statut</th>
              <th class="p-4">Reçu</th>
              <th class="p-4">Détail</th>
              <th class="p-4 text-right">Action</th>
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
                      {evenement.tentatives} tentatives
                    </span>
                  {/if}
                </td>
                <td class="p-4">
                  {#if evenement.erreur}
                    <span class="text-xs text-danger">{evenement.erreur}</span>
                  {:else if evenement.rejoueLe}
                    <span class="text-xs text-encre-faine">
                      rejoué le {dateHeure.format(new Date(evenement.rejoueLe))}
                    </span>
                  {:else}
                    <span class="text-encre-faine">—</span>
                  {/if}
                </td>
                <td class="p-4 text-right">
                  {#if evenement.statut === "echec" || evenement.statut === "recu"}
                    <div class="flex flex-wrap justify-end gap-2">
                      <form method="POST" action="?/rejouer">
                        <input
                          type="hidden"
                          name="evenementId"
                          value={evenement.evenementId}
                        />
                        <button class="ui-bouton ui-bouton--discret" type="submit">
                          Rejouer
                        </button>
                      </form>
                      <form method="POST" action="?/ignorerEvenement">
                        <input
                          type="hidden"
                          name="evenementId"
                          value={evenement.evenementId}
                        />
                        <button class="ui-bouton ui-bouton--discret" type="submit">
                          Ignorer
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
      Tâches planifiées
    </h2>
    <p class="text-sm text-encre-douce">
      Chaque tâche est suivie par son journal d’exécution. Une absence de plus
      de 2× la cadence ouvre une alerte.
    </p>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div role="region" tabindex="0" aria-label="Tableau des tâches planifiées" class="overflow-x-auto rounded-carte border border-bordure bg-surface">
      <table class="w-full min-w-[720px] text-left text-sm">
        <thead class="border-b border-bordure text-xs uppercase tracking-wide text-encre-faine">
          <tr>
            <th class="p-4">Tâche</th>
            <th class="p-4">État</th>
            <th class="p-4">Dernière exécution</th>
            <th class="p-4 text-right">Cadence</th>
            <th class="p-4 text-right">Seuil d’absence</th>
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
                  <span class="ui-badge ml-2">critique</span>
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
                  <span class="text-encre-faine">Aucune</span>
                {/if}
              </td>
              <td class="p-4 text-right tabular-nums">
                {tache.cadenceMinutes >= 1440
                  ? `${Math.round(tache.cadenceMinutes / 1440)} j`
                  : tache.cadenceMinutes >= 60
                    ? `${Math.round(tache.cadenceMinutes / 60)} h`
                    : `${tache.cadenceMinutes} min`}
              </td>
              <td class="p-4 text-right tabular-nums">
                {tache.seuilMinutes >= 1440
                  ? `${Math.round(tache.seuilMinutes / 1440)} j`
                  : tache.seuilMinutes >= 60
                    ? `${Math.round(tache.seuilMinutes / 60)} h`
                    : `${tache.seuilMinutes} min`}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  </section>

  {#if !data.situation}
    <p role="alert" class="ui-alerte ui-alerte--danger">
      Connexion owner absente : renseignez <code>MIGRATION_DATABASE_URL</code>
      pour activer la supervision cross-tenant.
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
      <table class="w-full min-w-[760px] text-left text-sm">
        <thead class="border-b border-bordure text-xs uppercase tracking-wide text-encre-faine">
          <tr>
            <th class="p-4">Espace</th>
            <th class="p-4">Statut</th>
            <th class="p-4 text-right">Logements</th>
            <th class="p-4 text-right">Réservations</th>
            <th class="p-4 text-right">Comptes</th>
            <th class="p-4 text-right">Audits 24 h</th>
            <th class="p-4">Journal</th>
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
              <td class="p-4 text-right tabular-nums">{ligne.logements}</td>
              <td class="p-4 text-right tabular-nums">{ligne.reservations}</td>
              <td class="p-4 text-right tabular-nums">{ligne.utilisateurs}</td>
              <td class="p-4 text-right tabular-nums">{ligne.audits24h}</td>
              <td class="p-4">
                <a
                  class="ui-lien-action"
                  href={`/journal?tenant=${ligne.tenantId}`}
                >
                  Consulter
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
      <span class="ui-badge ui-badge--accent">Global</span>
      <h2 class="text-lg font-semibold">Apparence du site</h2>
      <p class="text-sm text-encre-douce">
        Thème unique, accent, identité, aperçu signé, publication versionnée et
        retour arrière.
      </p>
    </a>
    <a class="ui-carte ui-carte--liee space-y-2" href="/supervision/assistant">
      <span class="ui-badge ui-badge--accent">Assistant</span>
      <h2 class="text-lg font-semibold">Routage LLM</h2>
      <p class="text-sm text-encre-douce">
        Modèles standard/premium, règles de routage et kill-switch global de la
        génération.
      </p>
    </a>
    <a class="ui-carte ui-carte--liee space-y-2" href="/supervision/fournisseurs">
      <span class="ui-badge ui-badge--accent">Channel manager</span>
      <h2 class="text-lg font-semibold">Fournisseurs</h2>
      <p class="text-sm text-encre-douce">
        Activer Beds24, Channex, Smoobu, Host Port ou Nobeds, puis choisir le
        fournisseur réellement utilisé par logement.
      </p>
    </a>
    <a class="ui-carte ui-carte--liee space-y-2" href="/journal">
      <span class="ui-badge">Audit</span>
      <h2 class="text-lg font-semibold">Journal d’audit</h2>
      <p class="text-sm text-encre-douce">
        Tous les changements sont tracés (acteur, cible, horodatage), filtrables
        et exportables en CSV.
      </p>
    </a>
    <a class="ui-carte ui-carte--liee space-y-2" href="/api/exports/tenant">
      <span class="ui-badge">Données</span>
      <h2 class="text-lg font-semibold">Export complet</h2>
      <p class="text-sm text-encre-douce">
        Archive JSON du tenant pour sauvegarde ou audit externe. Action tracée
        dans le journal.
      </p>
    </a>
  </section>

  <section class="space-y-3">
    <h2 class="text-lg font-semibold">Santé système</h2>
    <div class="grid gap-3 md:grid-cols-3">
      <article class="ui-carte space-y-2">
        <div class="flex items-center justify-between gap-2">
          <h3 class="font-semibold">Disque</h3>
          <span class:ui-badge--accent={data.sante.disque.ok} class="ui-badge">
            {data.sante.disque.ok ? "OK" : "Alerte"}
          </span>
        </div>
        <p class="text-sm text-encre-douce">
          {#if data.sante.disque.libreGo !== null}
            {data.sante.disque.libreGo} Go libres sur
            {data.sante.disque.totalGo} Go
          {:else}
            Indisponible
          {/if}
        </p>
        <p class="text-xs text-encre-faine">
          Seuil {data.sante.disque.seuilGo} Go · {data.sante.disque.chemin}
        </p>
        {#if data.sante.disque.erreur}
          <p class="text-xs text-danger">{data.sante.disque.erreur}</p>
        {/if}
      </article>

      <article class="ui-carte space-y-2">
        <div class="flex items-center justify-between gap-2">
          <h3 class="font-semibold">Certificat TLS</h3>
          <span class:ui-badge--accent={data.sante.tls.ok} class="ui-badge">
            {data.sante.tls.ok ? "OK" : "Alerte"}
          </span>
        </div>
        <p class="text-sm text-encre-douce">
          {#if data.sante.tls.joursRestants !== null}
            Expire dans {data.sante.tls.joursRestants} jour(s)
          {:else}
            Non vérifié
          {/if}
        </p>
        <p class="text-xs text-encre-faine">
          Seuil {data.sante.tls.seuilJours} jours · {data.sante.tls.hote ?? "—"}
        </p>
        {#if data.sante.tls.erreur}
          <p class="text-xs text-encre-faine">{data.sante.tls.erreur}</p>
        {/if}
      </article>

      <article class="ui-carte space-y-2">
        <div class="flex items-center justify-between gap-2">
          <h3 class="font-semibold">Box terrain</h3>
          <span class:ui-badge--accent={data.sante.box.ok} class="ui-badge">
            {data.sante.box.ok ? "OK" : "Alerte"}
          </span>
        </div>
        <p class="text-sm text-encre-douce">
          {#if data.sante.box.configure && data.sante.box.ageMinutes !== null}
            Dernier heartbeat il y a {data.sante.box.ageMinutes} min
          {:else}
            Aucun heartbeat reçu
          {/if}
        </p>
        <p class="text-xs text-encre-faine">
          Seuil {data.sante.box.seuilMinutes} min ·
          <code>POST /api/box/heartbeat</code>
        </p>
      </article>
    </div>
  </section>

  <section class="ui-carte space-y-3" aria-labelledby="seuils-titre">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h2 id="seuils-titre" class="text-lg font-semibold">
        Seuils d’alerte
      </h2>
      <p class="text-xs text-encre-faine">
        Modifiables sans redéploiement ; pris en compte en moins d’une minute.
      </p>
    </div>
    {#if data.seuilsEtat === "ok"}
      <p class="ui-alerte ui-alerte--succes" role="status">
        Seuils enregistrés.
      </p>
    {:else if data.seuilsEtat === "echec"}
      <p class="ui-alerte ui-alerte--danger" role="alert">
        Enregistrement impossible. Vérifier les journaux.
      </p>
    {/if}
    <form method="POST" action="?/seuils" class="grid gap-3 md:grid-cols-4">
      <label class="space-y-1 text-sm">
        <span class="font-medium">Disque (Go libres)</span>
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
        <span class="font-medium">Certificat TLS (jours)</span>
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
        <span class="font-medium">Heartbeat box (minutes)</span>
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
        <span class="font-medium">Renotification alerte (minutes)</span>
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
        <p class="text-sm font-medium">Cadences des tâches (minutes)</p>
        <p class="text-xs text-encre-faine">
          Vide = cadence du référentiel. Une cadence modifiée change aussi le
          seuil d’absence (2× la cadence).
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
          Enregistrer les seuils
        </button>
      </div>
    </form>
  </section>

  <section class="ui-carte space-y-3" aria-labelledby="escalade-titre">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h2 id="escalade-titre" class="text-lg font-semibold">
        Escalade messagerie
      </h2>
      <p class="text-xs text-encre-faine">
        FR-050 · appliquées au prochain contrôle, sans redéploiement.
      </p>
    </div>
    {#if data.escaladeEtat === "ok"}
      <p class="ui-alerte ui-alerte--succes" role="status">
        Règles d’escalade enregistrées.
      </p>
    {:else if data.escaladeEtat === "echec"}
      <p class="ui-alerte ui-alerte--danger" role="alert">
        Enregistrement impossible. Vérifier les journaux.
      </p>
    {/if}
    <form method="POST" action="?/escalade" class="grid gap-3 md:grid-cols-4">
      <label class="space-y-1 text-sm">
        <span class="font-medium">Délai de première réponse (minutes)</span>
        <input
          class="ui-champ"
          type="number"
          name="delaiPremiereReponseMinutes"
          min="0"
          max="525600"
          step="1"
          value={data.reglesEscalade?.delaiPremiereReponseMinutes ?? ""}
        />
        <span class="text-xs text-encre-faine">0 = règle désactivée.</span>
      </label>
      <label class="space-y-1 text-sm md:col-span-3">
        <span class="font-medium">Mots-clés d’urgence</span>
        <input
          class="ui-champ"
          type="text"
          name="motsClesUrgence"
          value={data.reglesEscalade?.motsClesUrgence ?? ""}
        />
        <span class="text-xs text-encre-faine">
          Séparés par des virgules ; comparaison insensible à la casse et aux accents.
        </span>
      </label>
      <div class="md:col-span-4">
        <button class="ui-bouton ui-bouton--primaire" type="submit">
          Enregistrer les règles d’escalade
        </button>
      </div>
    </form>
  </section>

  <section class="ui-carte space-y-3">
    <h2 class="text-lg font-semibold">Dernières publications</h2>
    {#if data.versions.length === 0}
      <p class="text-sm text-encre-douce">Aucune version publiée.</p>
    {:else}
      <ul class="space-y-2 text-sm">
        {#each data.versions as version (version.id)}
          <li class="flex flex-wrap items-center justify-between gap-2 border-b border-bordure pb-2 last:border-0">
            <span>Version {version.version} · {statuts[version.statut] ?? version.statut}</span>
            <span class="text-xs text-encre-faine">
              {version.publieLe
                ? new Intl.DateTimeFormat("fr-FR", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  }).format(new Date(version.publieLe))
                : "—"}
            </span>
          </li>
        {/each}
      </ul>
    {/if}
  </section>
</main>
