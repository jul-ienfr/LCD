
  <script lang="ts">
  import { formaterMessage as tf } from "@/lib/i18n/message";
  import { applyAction, deserialize } from "$app/forms";
  import type { ActionData, PageData } from "./$types";
  
  
  

  let { data, form }: { data: PageData; form: ActionData } = $props();

  const t = $derived(data.t);
  const tz = $derived(data.tz);
  const statuts = $derived(data.statuts);
  const jours = $derived(t.jours);
  const suffixeZone = $derived(data.zone ? `&zone=${data.zone}` : "");

  let sejourGlisse = $state<string | null>(null);
  let messageDeplacement = $state<string | null>(null);

  async function envoyerDeplacement(reservationId: string, debut: string) {
    messageDeplacement = null;
    const corps = new URLSearchParams({
      reservationId,
      debut,
      vue: data.vue,
    });
    try {
      const reponse = await fetch("?/deplacer", {
        method: "POST",
        body: corps,
        headers: { "x-sveltekit-action": "true" },
      });
      const resultat = deserialize(await reponse.text());
      if (resultat.type === "failure") {
        messageDeplacement =
          typeof resultat.data?.message === "string"
            ? resultat.data.message
            : t.deplacementRefuse;
      } else {
        await applyAction(resultat);
      }
    } catch {
      messageDeplacement = t.deplacementRefuse;
    }
  }

  function surDepot(event: DragEvent, date: string) {
    event.preventDefault();
    const id = sejourGlisse;
    sejourGlisse = null;
    if (!id) return;
    const sejour = data.reservations.find((entree) => entree.id === id);
    if (!sejour || sejour.debut === date) return;
    void envoyerDeplacement(id, date);
  }
</script>

<svelte:head>
  <title>{t.titrePage}</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-6xl space-y-8 px-6 py-10">
  <header class="ui-entete space-y-2">
    <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">
      {t.espace}
    </p>
    <h1 class="text-3xl font-semibold tracking-tight">{tf(t.titre, { mois: data.moisLabel }, data.langue)}</h1>
    {#if data.logement}
      <p class="text-encre-douce">
        {tf(t.resume, { nom: data.logement.nom, code: data.logement.code, r: data.reservations.length, b: data.blocages.length }, data.langue)}
      </p>
    {/if}
  </header>

  <section
    class="ui-carte space-y-3"
    class:border-alerte={data.stopVentes.actif}
    class:bg-alerte-douce={data.stopVentes.actif}
  >
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 class="text-lg font-semibold">
          {data.stopVentes.actif ? t.ventesSuspendues : t.stopGlobal}
        </h2>
        <p class="mt-1 text-sm text-encre-douce">
          {#if data.stopVentes.actif}
            {tf(t.depuis, { date: data.stopVentes.depuis ?? "—" }, data.langue)}
            {#if data.stopVentes.motif}{tf(t.motif, { motif: data.stopVentes.motif }, data.langue)}{/if}.
            {t.ventesSuspenduesAide}
          {:else}
            {t.stopAide}
          {/if}
        </p>
      </div>
      <form method="POST" action="?/basculerVentes" class="flex flex-wrap items-end gap-2">
        <input type="hidden" name="mois" value={data.mois} />
        <input type="hidden" name="logementId" value={data.logement?.id ?? ""} />
        {#if data.stopVentes.actif}
          <input type="hidden" name="suspendre" value="non" />
          <button class="ui-bouton ui-bouton--secondaire" type="submit">
            {t.reprendre}
          </button>
        {:else}
          <input type="hidden" name="suspendre" value="oui" />
          <label class="space-y-1 text-sm">
            <span class="ui-label">{t.motifFacultatif}</span>
            <input
              class="ui-champ"
              name="motif"
              maxlength="300"
              placeholder={t.motifPlaceholder}
            />
          </label>
          <button class="ui-bouton ui-bouton--primaire" type="submit">
            {t.toutArreter}
          </button>
        {/if}
      </form>
    </div>
    {#if form?.message}
      <p class={form.ok ? "ui-alerte ui-alerte--ok" : "ui-alerte ui-alerte--danger"} role={form.ok ? "status" : "alert"}>
        {form.message}
      </p>
    {/if}
    {#if data.ventes === "stop"}
      <p class="ui-alerte ui-alerte--ok" role="status">{t.ventesStop}</p>
    {:else if data.ventes === "reprise"}
      <p class="ui-alerte ui-alerte--ok" role="status">{t.ventesReprise}</p>
    {/if}
  </section>

  {#if data.vide}
    <section class="ui-carte space-y-3">
      <p class="text-encre-douce">
        {t.vide}
      </p>
      <a class="ui-bouton ui-bouton--primaire" href="/hote/logements">
        {t.gererLogements}
      </a>
    </section>
  {:else if data.logement}
    <div class="flex flex-wrap items-center gap-2">
      <a
        class="ui-bouton ui-bouton--secondaire ui-bouton--petit"
        href={`/hote/planning?mois=${data.moisPrecedent}&logement=${data.logement.id}${suffixeZone}`}
      >
        {t.moisPrecedent}
      </a>
      <a
        class="ui-bouton ui-bouton--fantome ui-bouton--petit"
        href={`/hote/planning?mois=${data.aujourdHui.slice(0, 7)}&logement=${data.logement.id}${suffixeZone}`}
      >
        {t.moisCourant}
      </a>
      <a
        class="ui-bouton ui-bouton--secondaire ui-bouton--petit"
        href={`/hote/planning?mois=${data.moisSuivant}&logement=${data.logement.id}${suffixeZone}`}
      >
        {t.moisSuivant}
      </a>
      <a
        class="ui-bouton ui-bouton--secondaire ui-bouton--petit"
        href={`/hote/planning/import?logement=${data.logement.id}`}
      >
        {t.importerOta}
      </a>
      <a
        class="ui-bouton ui-bouton--secondaire ui-bouton--petit"
        href={`/hote/planning/canaux?logement=${data.logement.id}`}
      >
        {t.canaux}
      </a>
      <a
        class="ui-bouton ui-bouton--fantome ui-bouton--petit"
        href={`/hote/planning?mois=${data.mois}&logement=${data.logement.id}${suffixeZone}${data.vue === "multi" ? "" : "&vue=multi"}`}
      >
        {data.vue === "multi" ? t.vueSimple : t.vueMulti}
      </a>

      <form class="ms-auto flex flex-wrap items-end gap-2" method="GET" action="/hote/planning">
        <input type="hidden" name="mois" value={data.mois} />
        {#if data.zones.length > 0}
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
        {/if}
        <label class="space-y-1">
          <span class="ui-label">{t.logement}</span>
          <select class="ui-champ py-2" name="logement">
            {#each data.logements as logement (logement.id)}
              <option value={logement.id} selected={logement.id === data.logement.id}>
                {logement.nom}
              </option>
            {/each}
          </select>
        </label>
        <button class="ui-bouton ui-bouton--secondaire ui-bouton--petit" type="submit">
          {t.afficher}
        </button>
      </form>
    </div>

    {#if data.deplacement}
      <p class="ui-alerte ui-alerte--ok" role="status">
        {tf(t.deplacementFait, { ref: data.deplacement }, data.langue)}
      </p>
    {/if}
    {#if messageDeplacement}
      <p class="ui-alerte ui-alerte--danger" role="alert">
        {messageDeplacement}
      </p>
    {/if}

    {#if data.vue === "multi"}
      <section class="ui-carte space-y-3">
        <div class="space-y-1">
          <h2 class="text-lg font-semibold">{t.multiTitre}</h2>
          <p class="text-sm text-encre-douce">{t.vueMulti}</p>
        </div>
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div class="overflow-x-auto rounded-carte border border-bordure" tabindex="0" aria-label={t.multiTitre}>
          <table class="w-full min-w-[900px] border-collapse text-xs">
            <thead>
              <tr class="border-b border-bordure bg-fond">
                <th class="sticky start-0 z-10 bg-fond p-2 text-start font-medium">{t.logement}</th>
                {#each jours as jour}
                  <th class="p-2 text-start font-medium">{jour}</th>
                {/each}
              </tr>
            </thead>
            <tbody>
              {#each data.multi as ligne (ligne.logementId)}
                <tr class="border-b border-bordure last:border-0">
                  <th class="sticky start-0 z-10 bg-surface p-2 text-start font-medium">
                    <a class="ui-lien-action" href={`/hote/planning?mois=${data.mois}&logement=${ligne.logementId}${suffixeZone}`}>
                      {ligne.nom}
                    </a>
                    <span class="block text-xs font-normal text-encre-faine">{ligne.code}</span>
                  </th>
                  {#each ligne.cellules as cellule (cellule.date)}
                    <td class="p-1 align-top">
                      <div
                        class="min-h-12 rounded border border-bordure p-1"
                        class:bg-alerte-douce={cellule.bloquee}
                      >
                        <span class="block text-[0.65rem] text-encre-faine">{cellule.date.slice(8)}</span>
                        {#if cellule.bloquee}
                          <span class="block truncate text-[0.65rem] text-alerte">{t.bloquee}</span>
                        {/if}
                        {#each cellule.reservations as reservation (reservation.id)}
                          <span class="mt-0.5 block truncate rounded bg-surface2 px-1 text-[0.65rem]">
                            {reservation.ref}
                          </span>
                        {/each}
                      </div>
                    </td>
                  {/each}
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      </section>
    {:else}
    <section class="ui-carte space-y-4">
      <div class="space-y-1">
        <h2 class="text-lg font-semibold">{t.creerReservation}</h2>
        <p class="text-sm text-encre-douce">{t.chevauchement}</p>
      </div>

      <form method="POST" action={`?/creer&logement=${encodeURIComponent(data.logement.id)}`} class="space-y-4">
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label class="space-y-2">
            <span class="ui-label">{t.logement}</span>
            <select class="ui-champ" name="logementId" required>
              {#each data.logements as logement (logement.id)}
                <option value={logement.id} selected={logement.id === data.logement.id}>
                  {logement.nom} ({logement.code})
                </option>
              {/each}
            </select>
          </label>
          <label class="space-y-2">
            <span class="ui-label">{t.reference}</span>
            <input class="ui-champ" name="ref" placeholder="resa-2026-001" required />
          </label>
          <label class="space-y-2">
            <span class="ui-label">{t.clientFacultatif}</span>
            <input class="ui-champ" name="clientNom" placeholder={t.clientPlaceholder} />
          </label>
          <label class="space-y-2">
            <span class="ui-label">{t.voyageurs}</span>
            <input class="ui-champ" name="voyageurs" type="number" min="1" max="20" value="2" />
          </label>
          <label class="space-y-2">
            <span class="ui-label">{t.debut}</span>
            <input class="ui-champ" name="debut" type="date" defaultValue={data.debutDefaut} required />
          </label>
          <label class="space-y-2">
            <span class="ui-label">{t.finExclusive}</span>
            <input class="ui-champ" name="fin" type="date" defaultValue={data.finDefaut} required />
          </label>
          <label class="space-y-2">
            <span class="ui-label">{t.montant}</span>
            <input class="ui-champ" name="montantEuros" inputmode="decimal" value="0" />
          </label>
        </div>

        {#if data.creation}
          <p class="ui-alerte ui-alerte--ok" role="status">
            {tf(t.creation, { ref: data.creation.ref, debut: data.creation.debut, fin: data.creation.fin }, data.langue)}
          </p>
        {/if}

        <button class="ui-bouton ui-bouton--primaire" type="submit">
          {t.creer}
        </button>
      </form>
    </section>

    <p class="text-sm text-encre-douce">{t.glisserAide}</p>

    <!-- `section` nommée = déjà une région : seul `tabindex` est nécessaire
         pour rendre le défilement horizontal accessible au clavier. -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <section
      class="overflow-x-auto rounded-carte border border-bordure bg-surface"
      tabindex="0"
      aria-label={tf(t.titre, { mois: data.moisLabel }, data.langue)}
    >
      <table class="w-full min-w-[760px] border-collapse text-sm">
        <thead>
          <tr class="border-b border-bordure bg-fond">
            {#each jours as jour}
              <th class="p-2 text-start font-medium">{jour}</th>
            {/each}
          </tr>
        </thead>
        <tbody>
          {#each data.grille as semaine, index}
            <tr class="border-b border-bordure last:border-0">
              {#each semaine as date, colonne}
                <td class="p-2 align-top">
                  {#if date}
                    {@const duJour = data.reservations.filter((r) => r.debut <= date && date < r.fin)}
                    {@const blocageJour = data.blocages.filter((b) => b.debut <= date && date < b.fin)}
                    <div
                      class="min-h-20 rounded-lg border border-bordure p-2"
                      role="group"
                      aria-label={date}
                      ondragover={(event) => event.preventDefault()}
                      ondrop={(event) => surDepot(event, date)}
                    >
                      <span class="block text-xs text-encre-faine">{date.slice(8)}</span>
                      <ul class="mt-1 space-y-1">
                        {#if blocageJour.length > 0}
                          <li class="rounded bg-alerte-douce px-2 py-1 text-xs text-alerte">
                            {t.bloquee}
                          </li>
                        {/if}
                        {#each duJour.slice(0, 2) as reservation (reservation.id)}
                          <li
                            class="cursor-grab truncate rounded bg-surface2 px-2 py-1 text-xs"
                            draggable="true"
                            title={t.deplacer}
                            ondragstart={() => (sejourGlisse = reservation.id)}
                            ondragend={() => (sejourGlisse = null)}
                          >
                            {reservation.ref}
                          </li>
                        {/each}
                        {#if duJour.length > 2}
                          <li class="text-xs text-encre-faine">+{duJour.length - 2}</li>
                        {/if}
                      </ul>
                    </div>
                  {/if}
                </td>
              {/each}
            </tr>
          {/each}
        </tbody>
      </table>
    </section>

    <section class="space-y-3">
      <h2 class="text-lg font-semibold">{t.reservationsMois}</h2>
      {#if data.reservations.length === 0}
        <p class="ui-carte border-dashed text-encre-douce">
          {t.aucuneReservation}
        </p>
      {:else}
        <ul class="divide-y divide-bordure overflow-hidden rounded-carte border border-bordure bg-surface">
          {#each data.reservations as reservation (reservation.id)}
            <li class="space-y-1 p-4">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <p class="font-medium">
                  {reservation.ref}
                  {reservation.clientNom ? ` — ${reservation.clientNom}` : ""}
                </p>
                <span class="ui-badge">{statuts[reservation.statut] ?? reservation.statut}</span>
              </div>
              <p class="text-sm text-encre-douce">
                {reservation.debut} → {reservation.fin} · {tf(t.nuits, { n: reservation.nuits }, data.langue)} · {tf(t.voyageurCount, { n: reservation.voyageurs }, data.langue)} · {reservation.montant}
              </p>
              <div class="flex flex-wrap gap-3 text-sm">
                <a class="ui-lien-action" href={reservation.lienVoyageur} target="_blank" rel="noreferrer">
                  {t.lienVoyageur}
                </a>
                <a class="ui-lien-action" href={reservation.lienContrat} target="_blank" rel="noreferrer">
                  {t.contrat}
                </a>
              </div>
              <details class="pt-2">
                <summary class="inline-flex min-h-11 min-w-11 cursor-pointer items-center text-sm text-encre-douce">{t.deplacer}</summary>
                <form method="POST" action="?/deplacer" class="mt-2 flex flex-wrap items-end gap-2">
                  <input type="hidden" name="reservationId" value={reservation.id} />
                  <input type="hidden" name="vue" value={data.vue} />
                  <label class="space-y-1">
                    <span class="ui-label">{t.deplacerVers}</span>
                    <input
                      class="ui-champ py-2"
                      type="date"
                      name="debut"
                      value={reservation.debut}
                      required
                    />
                  </label>
                  <button class="ui-bouton ui-bouton--secondaire ui-bouton--petit" type="submit">
                    {t.deplacerValider}
                  </button>
                </form>
              </details>
            </li>
          {/each}
        </ul>
      {/if}
    </section>

    <section class="space-y-3">
      <h2 class="text-lg font-semibold">{t.blocagesOta}</h2>

      {#if form?.message}
        <!-- Le serveur rend une CLÉ, l'écran la traduit : afficher la clé
             brute serait un message technique en production. -->
        <p class="ui-carte text-sm" role="status">
          {t[form.message as keyof typeof t] ?? form.message}
        </p>
      {/if}

      <!-- Poser un blocage (spec 008, T022 sexies). Ouvert au gestionnaire, à
           l'administrateur et au propriétaire ; le domaine tranche, l'écran ne
           fait que proposer. -->
      <form method="POST" action="?/poserBlocage" class="ui-carte flex flex-wrap items-end gap-2">
        <input type="hidden" name="logementId" value={data.logement.id} />
        <label class="flex flex-col text-sm">
          {t.blocageDebut}
          <input type="date" name="debut" required class="ui-champ" />
        </label>
        <label class="flex flex-col text-sm">
          {t.blocageFin}
          <input type="date" name="fin" required class="ui-champ" />
        </label>
        <label class="flex flex-col text-sm grow">
          {t.blocageMotif}
          <input type="text" name="motif" maxlength="120" class="ui-champ" />
        </label>
        <button type="submit" class="ui-bouton">{t.blocagePoser}</button>
      </form>
      <p class="text-sm text-encre-douce">{t.blocageAide}</p>

      {#if data.blocages.length === 0}
        <p class="ui-carte border-dashed text-encre-douce">
          {t.aucunBlocage}
        </p>
      {:else}
        <ul class="divide-y divide-bordure overflow-hidden rounded-carte border border-bordure bg-surface">
          {#each data.blocages as blocage (blocage.id)}
            <li class="flex flex-wrap items-center justify-between gap-2 p-4">
              <div>
                <p class="font-medium">{blocage.motif ?? t.indisponibiliteOta}</p>
                <p class="text-sm text-encre-douce">{blocage.debut} → {blocage.fin}</p>
                <p class="text-xs text-encre-douce">
                  {blocage.source === "manuel" ? t.blocageManuel : t.blocageOtaSource}
                </p>
              </div>
              <div class="flex items-center gap-2">
                <span class="ui-badge ui-badge--alerte">{t.bloque}</span>
                {#if blocage.source === "manuel"}
                  <form method="POST" action="?/retirerBlocage">
                    <input type="hidden" name="blocageId" value={blocage.id} />
                    <button type="submit" class="ui-bouton ui-bouton--discret">
                      {t.blocageRetirer}
                    </button>
                  </form>
                {/if}
              </div>
            </li>
          {/each}
        </ul>
      {/if}
    </section>
    {/if}
  {/if}
</main>
