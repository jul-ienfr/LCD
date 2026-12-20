<script lang="ts">
  import { formaterMessage as tf } from "@/lib/i18n/message";
  import { formaterEuros } from "@/lib/format";
  import GraphiqueBarres from "@/lib/components/ui/graphique-barres.svelte";
  import HeatmapOccupation from "@/lib/components/ui/heatmap-occupation.svelte";
  import Kpi from "@/lib/components/ui/kpi.svelte";
  import type { ActionData, PageData } from "./$types";

  let { data, form }: { data: PageData; form: ActionData } = $props();
  const t = $derived(data.t);
  const tz = $derived(data.tz);
</script>

<svelte:head>
  <title>{t.titrePage}</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-5xl space-y-8 px-6 py-12">
  <header class="space-y-2">
    <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">
      {t.espace}
    </p>
    <h1 class="text-3xl font-semibold tracking-tight">{tf(t.titre, { mois: data.periodeLibelle }, data.langue)}</h1>
    <p class="text-encre-douce">{t.description}</p>
  </header>

  <nav class="flex flex-wrap items-center gap-2" aria-label={t.titrePage}>
    <a class="ui-bouton ui-bouton--petit {data.onglet === 'performance' ? '' : 'ui-bouton--secondaire'}" href={data.liensOnglet.performance}>{t.ongletPerformance}</a>
    <a class="ui-bouton ui-bouton--petit {data.onglet === 'revenus' ? '' : 'ui-bouton--secondaire'}" href={data.liensOnglet.revenus}>{t.ongletRevenus}</a>
    <a class="ui-bouton ui-bouton--petit {data.onglet === 'demande' ? '' : 'ui-bouton--secondaire'}" href={data.liensOnglet.demande}>{t.ongletDemande}</a>
    <a class="ui-bouton ui-bouton--petit {data.onglet === 'exploitation' ? '' : 'ui-bouton--secondaire'}" href={data.liensOnglet.exploitation}>{t.ongletExploitation}</a>
  </nav>

  <nav class="flex flex-wrap items-center gap-2" aria-label={t.periodeMois}>
    <a class="ui-bouton ui-bouton--petit {data.periodeType === 'mois' ? '' : 'ui-bouton--secondaire'}" href={data.liensPeriode.mois}>{t.periodeMois}</a>
    <a class="ui-bouton ui-bouton--petit {data.periodeType === 'trimestre' ? '' : 'ui-bouton--secondaire'}" href={data.liensPeriode.trimestre}>{t.periodeTrimestre}</a>
    <a class="ui-bouton ui-bouton--petit {data.periodeType === 'annee' ? '' : 'ui-bouton--secondaire'}" href={data.liensPeriode.annee}>{t.periodeAnnee}</a>
    <a class="ui-bouton ui-bouton--petit {data.periodeType === 'personnalisee' ? '' : 'ui-bouton--secondaire'}" href={data.liensPeriode.personnalisee}>{t.periodePersonnalisee}</a>
  </nav>

  <div class="flex flex-wrap items-center gap-3">
    {#if data.periodeType !== "personnalisee"}
      <a class="ui-bouton ui-bouton--secondaire ui-bouton--petit" href={data.precedent}>{t.precedent}</a>
      <a class="ui-bouton ui-bouton--secondaire ui-bouton--petit" href={data.courant}>{t.courant}</a>
      <a class="ui-bouton ui-bouton--secondaire ui-bouton--petit" href={data.suivant}>{t.suivant}</a>
    {/if}
    <a class="ui-lien-action ms-auto inline-flex min-h-11 items-center text-sm" href="/hote/compta">{t.exportsTitre}</a>
  </div>

  <nav class="flex flex-wrap items-center gap-2 text-sm" aria-label={t.comparer}>
    <span class="text-encre-douce">{t.comparer} :</span>
    <a
      class="ui-lien-action {data.comparer === 'precedente' ? 'font-semibold underline' : ''}"
      href={data.liensComparaison.precedente}
    >{t.comparerPrecedente}</a>
    <span aria-hidden="true">·</span>
    <a
      class="ui-lien-action {data.comparer === 'n-1' ? 'font-semibold underline' : ''}"
      href={data.liensComparaison.nMoins1}
    >{t.comparerNMoins1}</a>
  </nav>

  <details class="rounded-2xl border border-bordure bg-surface p-4" open={data.periodeType === "personnalisee"}>
    <summary class="cursor-pointer text-sm font-medium">{t.periodePersonnalisee}</summary>
    <form class="mt-3 flex flex-wrap items-end gap-2" method="GET" action="/hote/rapports">
      <input type="hidden" name="onglet" value={data.onglet} />
      <input type="hidden" name="periode" value="personnalisee" />
      {#if data.comparer === "n-1"}
        <input type="hidden" name="comparer" value="n-1" />
      {/if}
      {#if data.zone}
        <input type="hidden" name="zone" value={data.zone} />
      {/if}
      <label class="space-y-1">
        <span class="ui-label">{t.debut}</span>
        <input class="ui-champ py-2" type="date" name="debut" value={data.debut} />
      </label>
      <label class="space-y-1">
        <span class="ui-label">{t.fin}</span>
        <input class="ui-champ py-2" type="date" name="fin" value={data.fin} />
      </label>
      <button class="ui-bouton ui-bouton--secondaire ui-bouton--petit" type="submit">{t.appliquer}</button>
    </form>
  </details>

  {#if data.zones.length > 0}
    <form class="flex flex-wrap items-end gap-2" method="GET" action="/hote/rapports">
      <input type="hidden" name="onglet" value={data.onglet} />
      {#if data.periodeType === "mois"}
        <input type="hidden" name="mois" value={data.ancre} />
      {:else if data.periodeType === "personnalisee"}
        <input type="hidden" name="periode" value="personnalisee" />
        <input type="hidden" name="debut" value={data.debut} />
        <input type="hidden" name="fin" value={data.fin} />
      {:else}
        <input type="hidden" name="periode" value={data.periodeType} />
        <input type="hidden" name="ancre" value={data.ancre} />
      {/if}
      {#if data.comparer === "n-1"}
        <input type="hidden" name="comparer" value="n-1" />
      {/if}
      <label class="space-y-1">
        <span class="ui-label">{tz.colZone}</span>
        <select class="ui-champ py-2" name="zone">
          <option value="" selected={data.zone === ""}>—</option>
          {#each data.zones as zone (zone.id)}
            <option value={zone.id} selected={zone.id === data.zone}>{zone.nom}</option>
          {/each}
        </select>
      </label>
      <button class="ui-bouton ui-bouton--secondaire ui-bouton--petit" type="submit">
        {t.filtrer}
      </button>
    </form>
  {/if}

  {#if data.onglet === "performance"}
    <section class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {#each data.kpis as kpi (kpi.libelle)}
        <Kpi libelle={kpi.libelle} valeur={kpi.valeur} note={kpi.note} />
      {/each}
    </section>

    <GraphiqueBarres
      titre={t.serieTitre}
      note={t.serieNote}
      points={data.serie.map((point) => ({
        libelle: point.libelle,
        valeur: point.caCentimes,
      }))}
      formatValeur={(valeur) => formaterEuros(valeur)}
      libelleDonnees={t.voirDonnees}
      enteteLibelle={t.colMois}
      enteteValeur={t.kpiCa}
    />

    <GraphiqueBarres
      titre={t.occupationSemaineTitre}
      note={t.occupationSemaineNote}
      points={data.occupationSemaine}
      formatValeur={(valeur) => `${valeur} %`}
      libelleDonnees={t.voirDonnees}
      enteteLibelle={t.colDate}
      enteteValeur={t.colOccupation}
    />

    <section class="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
      <Kpi libelle={t.recoTotal} valeur={data.recos.total} />
      <Kpi libelle={t.recoAppliquees} valeur={data.recos.appliquees} />
      <Kpi libelle={t.tauxAcceptation} valeur={data.recos.tauxAcceptation} />
      <Kpi libelle={t.gapNuits} valeur={data.gap.nuits} />
      <Kpi libelle={t.gapPotentiel} valeur={data.gap.potentiel} />
    </section>

    <section class="space-y-3">
      <h2 class="text-lg font-semibold">{t.blocagesTitre}</h2>
      <div class="grid gap-4 sm:grid-cols-2">
        <Kpi libelle={t.blocagesNuits} valeur={data.blocages.nuits} />
        <Kpi libelle={t.blocagesTaux} valeur={data.blocages.taux} />
      </div>
      {#if data.blocages.motifs.length > 0}
        <h3 class="text-sm font-medium text-encre-douce">{t.blocagesMotifsTitre}</h3>
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div class="overflow-x-auto rounded-2xl border border-bordure bg-surface" role="region" tabindex="0" aria-label={t.blocagesMotifsTitre}>
          <table class="ui-tableau min-w-[420px]">
            <thead>
              <tr>
                <th>{t.colMotif}</th>
                <th class="text-end">{t.colNombre}</th>
                <th class="text-end">{t.colNuits}</th>
              </tr>
            </thead>
            <tbody>
              {#each data.blocages.motifs as motif (motif.motif)}
                <tr>
                  <td>{motif.motif}</td>
                  <td class="text-end">{motif.nombre}</td>
                  <td class="text-end">{motif.nuits}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
    </section>

    <section class="space-y-3">
      <h2 class="text-lg font-semibold">{t.alertesTitre}</h2>
      {#if data.alertes.length === 0}
        <p class="rounded-2xl border border-dashed border-bordure p-6 text-encre-douce">
          {t.aucuneAlerte}
        </p>
      {:else}
        <ul class="space-y-2">
          {#each data.alertes as alerte (alerte.id)}
            <li class="rounded-xl border p-3 text-sm {alerte.severite === 'danger' ? 'border-danger bg-danger/10' : 'border-alerte bg-alerte/10'}">
              {alerte.message}
            </li>
          {/each}
        </ul>
      {/if}
    </section>

    <section class="space-y-3">
      <h2 class="text-lg font-semibold">{t.classementTitre}</h2>
      {#if data.parLogement.length === 0}
        <p class="rounded-2xl border border-dashed border-bordure p-6 text-encre-douce">
          {t.aucunLogement}
        </p>
      {:else}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div class="overflow-x-auto rounded-2xl border border-bordure bg-surface" role="region" tabindex="0" aria-label={t.classementTitre}>
          <table class="ui-tableau min-w-[900px]">
            <thead>
              <tr>
                <th>{t.colRang}</th>
                <th>{t.colLogement}</th>
                <th class="text-end">{t.colSejours}</th>
                <th class="text-end">{t.colNuits}</th>
                <th class="text-end">{t.colOccupation}</th>
                <th class="text-end">{t.colAdr}</th>
                <th class="text-end">{t.colRevpar}</th>
                <th class="text-end">{t.colCa}</th>
                <th class="text-end">{t.colPart}</th>
                <th class="text-end">{t.colNet}</th>
              </tr>
            </thead>
            <tbody>
              {#each data.parLogement as ligne (ligne.id)}
                <tr>
                  <td>{ligne.rang}</td>
                  <td>{ligne.nom}</td>
                  <td class="text-end">{ligne.sejours}</td>
                  <td class="text-end">{ligne.nuits}</td>
                  <td class="text-end">{ligne.occupation}</td>
                  <td class="text-end">{ligne.adr}</td>
                  <td class="text-end">{ligne.revpar}</td>
                  <td class="text-end">{ligne.ca}</td>
                  <td class="text-end">{ligne.part}</td>
                  <td class="text-end {ligne.netNegatif ? 'text-danger font-medium' : ''}">{ligne.net}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
    </section>

    <section class="space-y-3">
      <h2 class="text-lg font-semibold">{t.zonesTitre}</h2>
      {#if data.parZone.length === 0}
        <p class="rounded-2xl border border-dashed border-bordure p-6 text-encre-douce">
          {t.aucuneDonnee}
        </p>
      {:else}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div class="overflow-x-auto rounded-2xl border border-bordure bg-surface" role="region" tabindex="0" aria-label={t.zonesTitre}>
          <table class="ui-tableau min-w-[720px]">
            <thead>
              <tr>
                <th>{t.colZone}</th>
                <th class="text-end">{t.colLogements}</th>
                <th class="text-end">{t.colSejours}</th>
                <th class="text-end">{t.colNuits}</th>
                <th class="text-end">{t.colOccupation}</th>
                <th class="text-end">{t.colCa}</th>
                <th class="text-end">{t.colPart}</th>
                <th class="text-end">{t.colNet}</th>
              </tr>
            </thead>
            <tbody>
              {#each data.parZone as zone (zone.id)}
                <tr>
                  <td>{zone.nom}</td>
                  <td class="text-end">{zone.logements}</td>
                  <td class="text-end">{zone.sejours}</td>
                  <td class="text-end">{zone.nuits}</td>
                  <td class="text-end">{zone.occupation}</td>
                  <td class="text-end">{zone.ca}</td>
                  <td class="text-end">{zone.part}</td>
                  <td class="text-end {zone.netNegatif ? 'text-danger font-medium' : ''}">{zone.net}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
    </section>

    <HeatmapOccupation
      titre={t.calendrierTitre}
      note={t.calendrierNote}
      joursSemaine={data.joursSemaine}
      semaines={data.calendrier.semaines}
      libelleDonnees={t.voirDonnees}
      enteteDate={t.colDate}
      enteteOccupation={t.colOccupation}
      legende={t.legendeOccupation}
    />
  {:else if data.onglet === "revenus"}
    <section class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {#each data.kpis as kpi (kpi.libelle)}
        <Kpi libelle={kpi.libelle} valeur={kpi.valeur} note={kpi.note} />
      {/each}
    </section>

    <section class="space-y-3">
      <h2 class="text-lg font-semibold">{t.mixCanalTitre}</h2>
      {#if data.mixCanal.length === 0}
        <p class="rounded-2xl border border-dashed border-bordure p-6 text-encre-douce">
          {t.aucunCanal}
        </p>
      {:else}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div class="overflow-x-auto rounded-2xl border border-bordure bg-surface" role="region" tabindex="0" aria-label={t.mixCanalTitre}>
          <table class="ui-tableau min-w-[480px]">
            <thead>
              <tr>
                <th>{t.colCanal}</th>
                <th class="text-end">{t.colReservations}</th>
                <th class="text-end">{t.colCaCanal}</th>
                <th class="text-end">{t.colCommissionCanal}</th>
                <th class="text-end">{t.colFraisCanal}</th>
                <th class="text-end">{t.colNet}</th>
                <th class="text-end">{t.colPart}</th>
              </tr>
            </thead>
            <tbody>
              {#each data.mixCanal as canal (canal.canal)}
                <tr>
                  <td>{canal.canal}</td>
                  <td class="text-end">{canal.reservations}</td>
                  <td class="text-end">{canal.ca}</td>
                  <td class="text-end">{canal.commission}</td>
                  <td class="text-end">{canal.frais}</td>
                  <td class="text-end">{canal.net}</td>
                  <td class="text-end">{canal.part}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
    </section>

    <section class="space-y-3">
      <h2 class="text-lg font-semibold">{t.extrasTitre}</h2>
      <div class="grid gap-4 sm:grid-cols-3">
        <Kpi libelle={t.extrasTotal} valeur={data.extras.total} />
        <Kpi libelle={t.extrasTauxAttache} valeur={data.extras.tauxAttache} />
        <Kpi libelle={t.extrasPanier} valeur={data.extras.panier} />
      </div>
    </section>

    <section class="space-y-3">
      <h2 class="text-lg font-semibold">{t.parLogementTitre}</h2>
      {#if data.parLogement.length === 0}
        <p class="rounded-2xl border border-dashed border-bordure p-6 text-encre-douce">
          {t.aucunLogement}
        </p>
      {:else}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div class="overflow-x-auto rounded-2xl border border-bordure bg-surface" role="region" tabindex="0" aria-label={t.parLogementTitre}>
          <table class="ui-tableau min-w-[1320px]">
            <thead>
              <tr>
                <th>{t.colLogement}</th>
                <th class="text-end">{t.colCa}</th>
                <th class="text-end">{t.colExtras}</th>
                <th class="text-end">{t.colCaTotal}</th>
                <th class="text-end">{t.colPart}</th>
                <th class="text-end">{t.colCommission}</th>
                <th class="text-end">{t.colCommissionCanal}</th>
                <th class="text-end">{t.colFraisCanal}</th>
                <th class="text-end">{t.colCharges}</th>
                <th class="text-end">{t.colCoutMenage}</th>
                <th class="text-end">{t.colDepenses}</th>
                <th class="text-end">{t.colEntretien}</th>
                <th class="text-end">{t.colSinistres}</th>
                <th class="text-end">{t.colCoutNuit}</th>
                <th class="text-end">{t.colNet}</th>
                <th class="text-end">{t.colSeuilRentabilite}</th>
              </tr>
            </thead>
            <tbody>
              {#each data.parLogement as ligne (ligne.id)}
                <tr>
                  <td>{ligne.nom}</td>
                  <td class="text-end">{ligne.ca}</td>
                  <td class="text-end">{ligne.extras}</td>
                  <td class="text-end">{ligne.caTotal}</td>
                  <td class="text-end">{ligne.part}</td>
                  <td class="text-end">{ligne.commission}</td>
                  <td class="text-end">{ligne.commissionCanal}</td>
                  <td class="text-end">{ligne.fraisCanal}</td>
                  <td class="text-end">{ligne.charges}</td>
                  <td class="text-end">{ligne.coutMenage}</td>
                  <td class="text-end">{ligne.depenses}</td>
                  <td class="text-end">{ligne.coutEntretien}</td>
                  <td class="text-end">{ligne.coutSinistres}</td>
                  <td class="text-end">{ligne.coutParNuit}</td>
                  <td class="text-end {ligne.netNegatif ? 'text-danger font-medium' : ''}">{ligne.net}</td>
                  <td class="text-end" title={t.seuilRentabiliteNote}>{ligne.seuil} · {ligne.seuilNuits}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
    </section>

    <section class="space-y-3">
      <h2 class="text-lg font-semibold">{t.recouvrementTitre}</h2>
      <div class="grid gap-4 sm:grid-cols-4">
        <Kpi libelle={t.factureTotal} valeur={data.recouvrement.facture} />
        <Kpi libelle={t.encaisse} valeur={data.recouvrement.encaisse} />
        <Kpi libelle={t.tauxRecouvrement} valeur={data.recouvrement.taux} />
        <Kpi libelle={t.dso} valeur={data.recouvrement.dso} />
      </div>
      <h3 class="text-sm font-medium text-encre-douce">{t.balanceAgeeTitre}</h3>
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <div class="overflow-x-auto rounded-2xl border border-bordure bg-surface" role="region" tabindex="0" aria-label={t.balanceAgeeTitre}>
        <table class="ui-tableau min-w-[420px]">
          <thead>
            <tr>
              <th>{t.colTranche}</th>
              <th class="text-end">{t.colNombre}</th>
              <th class="text-end">{t.colMontant}</th>
            </tr>
          </thead>
          <tbody>
            {#each data.recouvrement.balanceAgee as tranche (tranche.libelle)}
              <tr>
                <td>{tranche.libelle}</td>
                <td class="text-end">{tranche.nombre}</td>
                <td class="text-end">{tranche.montant}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </section>

    <section class="space-y-3">
      <h2 class="text-lg font-semibold">{t.tauxRapprochement}</h2>
      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi libelle={t.tauxRapprochement} valeur={data.recouvrement.rapprochement.taux} />
        <Kpi libelle={t.lignesRapprochees} valeur={data.recouvrement.rapprochement.lignesRapprochees} />
        <Kpi libelle={t.lignesOrphelines} valeur={data.recouvrement.rapprochement.lignesOrphelines} />
        <Kpi libelle={t.ecartRapprochement} valeur={data.recouvrement.rapprochement.ecart} />
      </div>
    </section>

    <section class="space-y-3">
      <h2 class="text-lg font-semibold">{t.tresorerieTitre}</h2>
      <div class="grid gap-4 sm:grid-cols-2">
        <Kpi libelle={t.encaisse} valeur={data.tresorerie.total} />
        <Kpi libelle={t.colNombre} valeur={data.tresorerie.tranches.reduce((total, tranche) => total + tranche.nombre, 0)} />
      </div>
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <div class="overflow-x-auto rounded-2xl border border-bordure bg-surface" role="region" tabindex="0" aria-label={t.tresorerieTitre}>
        <table class="ui-tableau min-w-[420px]">
          <thead>
            <tr>
              <th>{t.colTranche}</th>
              <th class="text-end">{t.colNombre}</th>
              <th class="text-end">{t.colMontant}</th>
            </tr>
          </thead>
          <tbody>
            {#each data.tresorerie.tranches as tranche (tranche.libelle)}
              <tr>
                <td>{tranche.libelle}</td>
                <td class="text-end">{tranche.nombre}</td>
                <td class="text-end">{tranche.montant}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </section>

    <section class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Kpi libelle={t.relancesEnvoyees} valeur={data.relances.total} />
      <Kpi libelle={t.facturesRelancees} valeur={data.relances.factures} />
      <Kpi libelle={t.facturesPayees} valeur={data.relances.facturesPayees} />
      <Kpi libelle={t.tauxRecuperation} valeur={data.relances.tauxRecuperation} />
    </section>

    <section class="grid gap-4 sm:grid-cols-3">
      <Kpi libelle={t.payoutsPayes} valeur={data.payouts.payes} />
      <Kpi libelle={t.payoutsEnAttente} valeur={data.payouts.enAttente} />
      <Kpi libelle={t.delaiPaiement} valeur={data.payouts.delaiMoyen} />
    </section>

    <section class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Kpi libelle={t.relevesEnvoyes} valeur={data.releves.envoyes} />
      <Kpi libelle={t.relevesConsultes} valeur={data.releves.consultes} />
      <Kpi libelle={t.relevesEchecs} valeur={data.releves.echecs} />
      <Kpi libelle={t.tauxConsultation} valeur={data.releves.tauxConsultation} />
    </section>
  {:else if data.onglet === "demande"}
    <section class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Kpi libelle={t.visiteurs} valeur={data.demande.visiteurs} />
      <Kpi libelle={t.sessions} valeur={data.demande.sessions} />
      <Kpi libelle={t.pagesVues} valeur={data.demande.pagesVues} />
      <Kpi libelle={t.soumissions} valeur={data.demande.soumissions} />
      <Kpi libelle={t.conversions} valeur={data.demande.conversions} />
      <Kpi libelle={t.tauxConversion} valeur={data.demande.tauxConversion} />
      <Kpi libelle={t.revenuAttribue} valeur={data.demande.revenuAttribue} />
      <Kpi libelle={t.annulationsKpi} valeur={data.demande.annulations} note={data.demande.tauxAnnulation} />
      <Kpi libelle={t.panierMoyen} valeur={data.demande.panierMoyen} />
      <Kpi libelle={t.panierParVoyageur} valeur={data.demande.panierParVoyageur} />
      <Kpi libelle={t.pickup7j} valeur={data.demande.pickup.nombre} note={`${data.demande.pickup.ca} · ${data.demande.pickup.variation}`} />
    </section>
    <p class="text-sm text-encre-douce">{t.pickupNote}</p>

    <GraphiqueBarres
      titre={t.dureeSejourTitre}
      note={t.dureeSejourNote}
      points={data.demande.repartitionDuree.map((tranche) => ({
        libelle: tranche.libelle,
        valeur: tranche.nombre,
      }))}
      formatValeur={(valeur) => String(valeur)}
      libelleDonnees={t.voirDonnees}
      enteteLibelle={t.colNuits}
      enteteValeur={t.colSejours}
    />

    <GraphiqueBarres
      titre={t.leadTimeTitre}
      note={t.leadTimeNote}
      points={data.demande.repartitionLeadTime.map((tranche) => ({
        libelle: tranche.libelle,
        valeur: tranche.nombre,
      }))}
      formatValeur={(valeur) => String(valeur)}
      libelleDonnees={t.voirDonnees}
      enteteLibelle={t.uniteJours}
      enteteValeur={t.colSejours}
    />

    <GraphiqueBarres
      titre={t.tailleGroupeTitre}
      note={t.tailleGroupeNote}
      points={data.demande.repartitionGroupe.map((tranche) => ({
        libelle: tranche.libelle,
        valeur: tranche.nombre,
      }))}
      formatValeur={(valeur) => String(valeur)}
      libelleDonnees={t.voirDonnees}
      enteteLibelle={t.colVoyageurs}
      enteteValeur={t.colSejours}
    />

    <section class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Kpi libelle={t.clientsRecurrents} valeur={data.demande.clientsRecurrents} note={data.demande.clientsTotal} />
      <Kpi libelle={t.tauxRecurrence} valeur={data.demande.tauxRecurrence} />
      <Kpi libelle={t.ltvSimple} valeur={data.demande.ltv} note={`${t.ltvRecurrents} : ${data.demande.ltvRecurrents}`} />
      <Kpi libelle={t.partCaRecurrents} valeur={data.demande.partCaRecurrents} />
      <Kpi libelle={t.paniersOuverts} valeur={data.demande.paniersOuverts} />
      <Kpi libelle={t.paniersValeur} valeur={data.demande.paniersOuvertsValeur} />
      <Kpi libelle={t.paniersPayes} valeur={data.demande.paniersPayes} />
      <Kpi libelle={t.tauxRecuperationPaniers} valeur={data.demande.tauxRecuperationPaniers} />
    </section>

    <section class="space-y-3">
      <h2 class="text-lg font-semibold">{t.parCanalTitre}</h2>
      {#if data.demande.parCanal.length === 0}
        <p class="rounded-2xl border border-dashed border-bordure p-6 text-encre-douce">
          {t.aucuneDonnee}
        </p>
      {:else}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div class="overflow-x-auto rounded-2xl border border-bordure bg-surface" role="region" tabindex="0" aria-label={t.parCanalTitre}>
          <table class="ui-tableau min-w-[560px]">
            <thead>
              <tr>
                <th>{t.colCanal}</th>
                <th class="text-end">{t.colSejours}</th>
                <th class="text-end">{t.colAnnulations}</th>
                <th class="text-end">{t.colTauxAnnulation}</th>
                <th class="text-end">{t.colCaCanal}</th>
              </tr>
            </thead>
            <tbody>
              {#each data.demande.parCanal as canal (canal.canal)}
                <tr>
                  <td>{canal.canal}</td>
                  <td class="text-end">{canal.sejours}</td>
                  <td class="text-end">{canal.annulations}</td>
                  <td class="text-end">{canal.tauxAnnulation}</td>
                  <td class="text-end">{canal.ca}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
    </section>

    <section class="grid gap-4 sm:grid-cols-3">
      <Kpi libelle={t.kpiDuree} valeur={data.demande.dureeMoyenne} />
      <Kpi libelle={t.kpiLeadTime} valeur={data.demande.leadTime} />
      <Kpi libelle={t.tauxAnnulation} valeur={data.demande.tauxAnnulation} />
    </section>

    <section class="grid gap-4 sm:grid-cols-2">
      <Kpi libelle={t.partLastMinute} valeur={data.demande.partLastMinute} note={`${data.demande.lastMinute}`} />
      <Kpi libelle={t.partSejoursCourts} valeur={data.demande.partSejoursCourts} note={`${data.demande.sejoursCourts}`} />
    </section>
    <p class="text-sm text-encre-douce">{t.delaisSejoursNote}</p>

    <section class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Kpi libelle={t.demandesSejour} valeur={data.demande.demandesTotal} />
      <Kpi libelle={t.demandesConverties} valeur={data.demande.demandesConverties} />
      <Kpi libelle={t.demandesRefusees} valeur={data.demande.demandesRefusees} />
      <Kpi libelle={t.tauxConversionDemandes} valeur={data.demande.tauxConversionDemandes} />
    </section>

    <section class="space-y-3">
      <h2 class="text-lg font-semibold">{t.motifsRefusTitre}</h2>
      {#if data.demande.motifsRefus.length === 0}
        <p class="rounded-2xl border border-dashed border-bordure p-6 text-encre-douce">
          {t.aucuneDonnee}
        </p>
      {:else}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div class="overflow-x-auto rounded-2xl border border-bordure bg-surface" role="region" tabindex="0" aria-label={t.motifsRefusTitre}>
          <table class="ui-tableau min-w-[480px]">
            <thead>
              <tr>
                <th>{t.motifRefus}</th>
                <th class="text-end">{t.colNombre}</th>
              </tr>
            </thead>
            <tbody>
              {#each data.demande.motifsRefus as motif (motif.motif)}
                <tr>
                  <td>{motif.motif}</td>
                  <td class="text-end">{motif.nombre}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
    </section>

    <section class="space-y-3">
      <h2 class="text-lg font-semibold">{t.promotionsTitre}</h2>
      {#if data.demande.promotions.length === 0}
        <p class="rounded-2xl border border-dashed border-bordure p-6 text-encre-douce">
          {t.aucunePromotion}
        </p>
      {:else}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div class="overflow-x-auto rounded-2xl border border-bordure bg-surface" role="region" tabindex="0" aria-label={t.promotionsTitre}>
          <table class="ui-tableau min-w-[480px]">
            <thead>
              <tr>
                <th>{t.colCode}</th>
                <th class="text-end">{t.colReservations}</th>
                <th class="text-end">{t.colCaCanal}</th>
                <th class="text-end">{t.colPart}</th>
              </tr>
            </thead>
            <tbody>
              {#each data.demande.promotions as promotion (promotion.code)}
                <tr>
                  <td>{promotion.code}</td>
                  <td class="text-end">{promotion.reservations}</td>
                  <td class="text-end">{promotion.ca}</td>
                  <td class="text-end">{promotion.part}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
    </section>

    <section class="space-y-3">
      <h2 class="text-lg font-semibold">{t.pagesTitre}</h2>
      {#if data.demande.pages.length === 0}
        <p class="rounded-2xl border border-dashed border-bordure p-6 text-encre-douce">
          {t.aucuneDonnee}
        </p>
      {:else}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div class="overflow-x-auto rounded-2xl border border-bordure bg-surface" role="region" tabindex="0" aria-label={t.pagesTitre}>
          <table class="ui-tableau min-w-[480px]">
            <thead>
              <tr>
                <th>{t.colPage}</th>
                <th class="text-end">{t.sessions}</th>
                <th class="text-end">{t.colNombre}</th>
              </tr>
            </thead>
            <tbody>
              {#each data.demande.pages as page (page.page)}
                <tr>
                  <td>{page.page}</td>
                  <td class="text-end">{page.sessions}</td>
                  <td class="text-end">{page.evenements}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
    </section>

    <section class="space-y-3">
      <h2 class="text-lg font-semibold">{t.campagnesTitre}</h2>
      {#if data.demande.campagnes.length === 0}
        <p class="rounded-2xl border border-dashed border-bordure p-6 text-encre-douce">
          {t.aucuneDonnee}
        </p>
      {:else}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div class="overflow-x-auto rounded-2xl border border-bordure bg-surface" role="region" tabindex="0" aria-label={t.campagnesTitre}>
          <table class="ui-tableau min-w-[620px]">
            <thead>
              <tr>
                <th>{t.colSource}</th>
                <th>{t.colCampagne}</th>
                <th class="text-end">{t.sessions}</th>
                <th class="text-end">{t.colConversions}</th>
                <th class="text-end">{t.colRevenu}</th>
              </tr>
            </thead>
            <tbody>
              {#each data.demande.campagnes as campagne, index (`${campagne.source}-${campagne.campagne}-${index}`)}
                <tr>
                  <td>{campagne.source}</td>
                  <td>{campagne.campagne}</td>
                  <td class="text-end">{campagne.sessions}</td>
                  <td class="text-end">{campagne.conversions}</td>
                  <td class="text-end">{campagne.revenu}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
    </section>

    <section class="space-y-3">
      <h2 class="text-lg font-semibold">{t.sourcesTitre}</h2>
      {#if data.mixCanal.length === 0}
        <p class="rounded-2xl border border-dashed border-bordure p-6 text-encre-douce">
          {t.aucunCanal}
        </p>
      {:else}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div class="overflow-x-auto rounded-2xl border border-bordure bg-surface" role="region" tabindex="0" aria-label={t.sourcesTitre}>
          <table class="ui-tableau min-w-[480px]">
            <thead>
              <tr>
                <th>{t.colCanal}</th>
                <th class="text-end">{t.colReservations}</th>
                <th class="text-end">{t.colCaCanal}</th>
                <th class="text-end">{t.colCommissionCanal}</th>
                <th class="text-end">{t.colFraisCanal}</th>
                <th class="text-end">{t.colNet}</th>
                <th class="text-end">{t.colPart}</th>
              </tr>
            </thead>
            <tbody>
              {#each data.mixCanal as canal (canal.canal)}
                <tr>
                  <td>{canal.canal}</td>
                  <td class="text-end">{canal.reservations}</td>
                  <td class="text-end">{canal.ca}</td>
                  <td class="text-end">{canal.commission}</td>
                  <td class="text-end">{canal.frais}</td>
                  <td class="text-end">{canal.net}</td>
                  <td class="text-end">{canal.part}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
    </section>
  {:else}
    <section class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Kpi libelle={t.incidentsOuverts} valeur={data.exploitation.ticketsOuverts} />
      <Kpi libelle={t.incidentsUrgents} valeur={data.exploitation.incidentsUrgents} ton={data.exploitation.incidentsUrgents > 0 ? "danger" : "neutre"} />
      <Kpi libelle={t.ticketsPeriode} valeur={data.exploitation.ticketsPeriode} />
      <Kpi libelle={t.delaiCloture} valeur={data.exploitation.mttrJours} />
      <Kpi libelle={t.messagesNonLus} valeur={data.exploitation.messagesNonLus} />
      <Kpi libelle={t.filsSansLecture} valeur={data.exploitation.filsSansLecture} note={tf(t.filsOuverts, { n: data.exploitation.filsOuverts }, data.langue)} />
      <Kpi libelle={t.departsNonConfirmes} valeur={data.exploitation.departsNonConfirmes} />
    </section>

    <section class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Kpi libelle={t.messagesEntrants} valeur={data.exploitation.messagesEntrants} />
      <Kpi libelle={t.messagesSortants} valeur={data.exploitation.messagesSortants} />
      <Kpi libelle={t.tauxReponseMessages} valeur={data.exploitation.tauxReponseMessages} />
      <Kpi libelle={t.delaiPremiereReponse} valeur={data.exploitation.delaiPremiereReponse} />
    </section>

    <section class="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
      <Kpi libelle={t.menages} valeur={data.exploitation.menages} />
      <Kpi libelle={t.menageCoutTotal} valeur={data.exploitation.menageCoutTotal} />
      <Kpi libelle={t.menageScoreMoyen} valeur={data.exploitation.menageScoreMoyen} />
      <Kpi libelle={t.menageDureeMoyenne} valeur={data.exploitation.menageDureeMoyenne} />
      <Kpi libelle={t.menageCoutParSejour} valeur={data.exploitation.menageCoutParSejour} />
    </section>

    <section class="space-y-3">
      <h2 class="text-lg font-semibold">{t.menages}</h2>
      {#if data.exploitation.menagesDetail.length === 0}
        <p class="rounded-2xl border border-dashed border-bordure p-6 text-encre-douce">
          {t.aucuneDonnee}
        </p>
      {:else}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div class="overflow-x-auto rounded-2xl border border-bordure bg-surface" role="region" tabindex="0" aria-label={t.menages}>
          <table class="ui-tableau min-w-[560px]">
            <thead>
              <tr>
                <th>{t.colLogement}</th>
                <th class="text-end">{t.menages}</th>
                <th class="text-end">{t.menageCoutTotal}</th>
                <th class="text-end">{t.menageScoreMoyen}</th>
                <th class="text-end">{t.menageDureeMoyenne}</th>
              </tr>
            </thead>
            <tbody>
              {#each data.exploitation.menagesDetail as ligne (ligne.id)}
                <tr>
                  <td>{ligne.nom}</td>
                  <td class="text-end">{ligne.menages}</td>
                  <td class="text-end">{ligne.cout}</td>
                  <td class="text-end">{ligne.scoreMoyen}</td>
                  <td class="text-end">{ligne.dureeMoyenne}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
    </section>

    <section class="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
      <Kpi libelle={t.menagesRetard} valeur={data.exploitation.menagesRetard} ton={data.exploitation.menagesRetard > 0 ? "danger" : "neutre"} note={`${data.exploitation.menages} ${t.menages.toLowerCase()}`} />
      <Kpi libelle={t.menagesProblemes} valeur={data.exploitation.menagesProblemes} ton={data.exploitation.menagesProblemes > 0 ? "danger" : "neutre"} />
      <Kpi libelle={t.menagesTauxRetard} valeur={data.exploitation.menagesTauxRetard} />
      <Kpi libelle={t.menagesChecklist} valeur={`${data.exploitation.menagesChecklistsCompletes} / ${data.exploitation.menagesFaits}`} />
      <Kpi libelle={t.menagesTauxChecklist} valeur={data.exploitation.menagesTauxChecklist} />
    </section>

    {#if data.exploitation.menagesRetardDetail.length > 0}
      <section class="space-y-3">
        <h2 class="text-lg font-semibold">{t.menagesRetardTitre}</h2>
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div class="overflow-x-auto rounded-2xl border border-bordure bg-surface" role="region" tabindex="0" aria-label={t.menagesRetardTitre}>
          <table class="ui-tableau min-w-[760px]">
            <thead>
              <tr>
                <th>{t.colReference}</th>
                <th>{t.colLogement}</th>
                <th>{t.colMenageLe}</th>
                <th>{t.colArrivee}</th>
                <th>{t.colChecklist}</th>
                <th>{t.colStatut}</th>
              </tr>
            </thead>
            <tbody>
              {#each data.exploitation.menagesRetardDetail as ligne (ligne.id)}
                <tr>
                  <td>{ligne.ref}</td>
                  <td>{ligne.logement}</td>
                  <td>{ligne.menageLe}</td>
                  <td>{ligne.arrivee}</td>
                  <td>{ligne.checklist}</td>
                  <td>{ligne.statut === "fait" ? t.statutMenageFait : t.statutMenagePlanifie}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      </section>
    {/if}

    <section class="space-y-3">
      <h2 class="text-lg font-semibold">{t.accesSerrureTitre}</h2>
      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
        <Kpi libelle={t.accesActifs} valeur={data.exploitation.accesSerrure.actifs} />
        <Kpi libelle={t.accesAVenir} valeur={data.exploitation.accesSerrure.aVenir} />
        <Kpi libelle={t.accesExpires} valeur={data.exploitation.accesSerrure.expires} />
        <Kpi libelle={t.accesRevoques} valeur={data.exploitation.accesSerrure.revoques} />
        <Kpi libelle={t.accesARenouveler} valeur={data.exploitation.accesSerrure.aRenouveler} ton={data.exploitation.accesSerrure.aRenouveler > 0 ? "alerte" : "neutre"} />
        <Kpi libelle={t.accesTauxRevocation} valeur={data.exploitation.accesSerrure.tauxRevocation} />
      </div>
      {#if data.exploitation.accesSerrure.detail.length > 0}
        <h3 class="text-sm font-medium text-encre-douce">{t.accesDetailTitre}</h3>
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div class="overflow-x-auto rounded-2xl border border-bordure bg-surface" role="region" tabindex="0" aria-label={t.accesDetailTitre}>
          <table class="ui-tableau min-w-[560px]">
            <thead>
              <tr>
                <th>{t.colLogement}</th>
                <th class="text-end">{t.colTotal}</th>
                <th class="text-end">{t.colActifs}</th>
                <th class="text-end">{t.colExpires}</th>
                <th class="text-end">{t.colRevoques}</th>
              </tr>
            </thead>
            <tbody>
              {#each data.exploitation.accesSerrure.detail as ligne (ligne.logementId)}
                <tr>
                  <td>{ligne.logement}</td>
                  <td class="text-end">{ligne.total}</td>
                  <td class="text-end">{ligne.actifs}</td>
                  <td class="text-end">{ligne.expires}</td>
                  <td class="text-end">{ligne.revoques}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
    </section>

    <section class="grid gap-4 sm:grid-cols-3">
      <Kpi libelle={t.cautionsMontant} valeur={data.exploitation.cautionsMontant} />
      <Kpi libelle={t.cautionsRetenues} valeur={data.exploitation.cautionsRetenues} />
      <Kpi libelle={t.tauxCapture} valeur={data.exploitation.tauxCapture} />
    </section>

    <section class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Kpi libelle={t.noteMoyenne} valeur={data.exploitation.avisNoteMoyenne} note={String(data.exploitation.avisTotal)} />
      <Kpi libelle={t.tauxReponse} valeur={data.exploitation.avisTauxReponse} />
      <Kpi libelle={t.delaiReponse} valeur={data.exploitation.avisDelaiReponse} />
    </section>

    <section class="grid gap-4 sm:grid-cols-3">
      <Kpi libelle={t.taxeSejour} valeur={data.exploitation.taxeSejour} />
      <Kpi libelle={t.taxeSejourAttendue} valeur={data.exploitation.taxeSejourAttendue} />
      <Kpi libelle={t.taxeSejourEcart} valeur={data.exploitation.taxeSejourEcart} />
    </section>

    <GraphiqueBarres
      titre={t.avisTitre}
      points={data.exploitation.avisDistribution.map((note) => ({
        libelle: note.libelle,
        valeur: note.nombre,
      }))}
      formatValeur={(valeur) => String(valeur)}
      libelleDonnees={t.voirDonnees}
      enteteLibelle={t.colNote}
      enteteValeur={t.colNombre}
    />

    <GraphiqueBarres
      titre={t.avisTendanceTitre}
      note={t.avisTendanceNote}
      points={data.exploitation.avisTendance.map((point) => ({
        libelle: point.libelle,
        valeur: point.note ?? 0,
      }))}
      formatValeur={(valeur) => (valeur === 0 ? "—" : valeur.toFixed(1))}
      libelleDonnees={t.voirDonnees}
      enteteLibelle={t.colMois}
      enteteValeur={t.colNote}
    />

    {#if data.exploitation.avisParLogementSource.length > 0}
      <section class="space-y-3">
        <h2 class="text-lg font-semibold">{t.avisParLogementTitre}</h2>
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div class="overflow-x-auto rounded-2xl border border-bordure bg-surface" role="region" tabindex="0" aria-label={t.avisParLogementTitre}>
          <table class="ui-tableau min-w-[620px]">
            <thead>
              <tr>
                <th>{t.colLogement}</th>
                <th>{t.colSource}</th>
                <th class="text-end">{t.colNombre}</th>
                <th class="text-end">{t.colNote}</th>
                <th class="text-end">{t.tauxReponse}</th>
              </tr>
            </thead>
            <tbody>
              {#each data.exploitation.avisParLogementSource as ligne (`${ligne.logementId}-${ligne.source}`)}
                <tr>
                  <td>{ligne.logement}</td>
                  <td>{ligne.source}</td>
                  <td class="text-end">{ligne.nombre}</td>
                  <td class="text-end">{ligne.moyenne}</td>
                  <td class="text-end">{ligne.tauxReponse}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      </section>
    {/if}

    <section class="space-y-4">
      <div>
        <h2 class="text-lg font-semibold">{t.qualiteAnnoncesTitre}</h2>
        <p class="mt-1 text-sm text-encre-douce">{t.qualiteAnnoncesNote}</p>
      </div>

      <section class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi libelle={t.qualiteAnnoncesCompletes} valeur={`${data.exploitation.qualiteAnnonces.complets} / ${data.exploitation.qualiteAnnonces.total}`} />
        <Kpi libelle={t.qualiteAnnoncesPubliees} valeur={data.exploitation.qualiteAnnonces.publies} note={String(data.exploitation.qualiteAnnonces.total)} />
        <Kpi libelle={t.qualiteAnnoncesScore} valeur={data.exploitation.qualiteAnnonces.scoreMoyen} />
        <Kpi libelle={t.qualiteAnnoncesManquantes} valeur={data.exploitation.qualiteAnnonces.manquantesTotal} />
      </section>

      {#if data.exploitation.qualiteAnnonces.total === 0}
        <p class="rounded-2xl border border-dashed border-bordure p-6 text-encre-douce">
          {t.aucuneAnnonce}
        </p>
      {:else}
        <GraphiqueBarres
          titre={t.qualiteAnnoncesManquantesTitre}
          note={t.qualiteAnnoncesNote}
          points={data.exploitation.qualiteAnnonces.mentions.map((mention) => ({
            libelle: mention.libelle,
            valeur: mention.manquantes,
          }))}
          formatValeur={(valeur) => String(valeur)}
          libelleDonnees={t.voirDonnees}
          enteteLibelle={t.colMention}
          enteteValeur={t.colAnnonces}
        />

        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div class="overflow-x-auto rounded-2xl border border-bordure bg-surface" role="region" tabindex="0" aria-label={t.qualiteAnnoncesTitre}>
          <table class="ui-tableau min-w-[760px]">
            <thead>
              <tr>
                <th>{t.colLogement}</th>
                <th>{t.colPublication}</th>
                <th class="text-end">{t.colScore}</th>
                <th>{t.colDpeGes}</th>
                <th>{t.colEnregistrement}</th>
                <th>{t.colManquantes}</th>
              </tr>
            </thead>
            <tbody>
              {#each data.exploitation.qualiteAnnonces.lignes as ligne (ligne.id)}
                <tr>
                  <td>{ligne.nom}</td>
                  <td>{ligne.publication === "publiee" ? t.publicationPubliee : t.publicationBrouillon}</td>
                  <td class="text-end">{ligne.score}</td>
                  <td>{ligne.dpeGes}</td>
                  <td>{ligne.enregistrement}</td>
                  <td>{ligne.manquantes}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        {#if data.exploitation.qualiteAnnonces.autres > 0}
          <p class="text-sm text-encre-douce">
            {tf(t.qualiteAnnoncesAutres, { n: data.exploitation.qualiteAnnonces.autres }, data.langue)}
          </p>
        {/if}
      {/if}
    </section>

    <section class="space-y-4">
      <div>
        <h2 class="text-lg font-semibold">{t.rgpdTitre}</h2>
        <p class="mt-1 text-sm text-encre-douce">{t.rgpdNote}</p>
      </div>

      <section class="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Kpi libelle={t.rgpdCouverture} valeur={data.exploitation.rgpd.pourcentage} note={data.exploitation.rgpd.complet ? undefined : data.exploitation.rgpd.manquants} />
        <Kpi libelle={t.rgpdActifs} valeur={data.exploitation.rgpd.actifs} />
        <Kpi libelle={t.rgpdDocumentes} valeur={data.exploitation.rgpd.documentes} />
        <Kpi libelle={t.auditTotal} valeur={data.exploitation.rgpd.auditTotal} />
        <Kpi libelle={t.auditRgpd} valeur={data.exploitation.rgpd.auditRgpd} />
      </section>

      {#if data.exploitation.rgpd.auditFamilles.length > 0}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div class="overflow-x-auto rounded-2xl border border-bordure bg-surface" role="region" tabindex="0" aria-label={t.auditFamillesTitre}>
          <table class="ui-tableau min-w-[420px]">
            <thead>
              <tr>
                <th>{t.colFamille}</th>
                <th class="text-end">{t.colEvenements}</th>
              </tr>
            </thead>
            <tbody>
              {#each data.exploitation.rgpd.auditFamilles as famille (famille.famille)}
                <tr>
                  <td>{famille.famille}</td>
                  <td class="text-end">{famille.nombre}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
    </section>

    <section class="space-y-4">
      <div>
        <h2 class="text-lg font-semibold">{t.questionnairesTitre}</h2>
        <p class="mt-1 text-sm text-encre-douce">{t.questionnairesNote}</p>
      </div>

      <section class="grid gap-4 sm:grid-cols-2">
        <Kpi libelle={t.questionnairesReponses} valeur={data.exploitation.questionnaires.total} />
        <Kpi libelle={t.questionnairesMoyenne} valeur={data.exploitation.questionnaires.moyenne} />
      </section>

      {#if data.exploitation.questionnaires.total === 0}
        <p class="rounded-2xl border border-dashed border-bordure p-6 text-encre-douce">
          {t.aucunQuestionnaire}
        </p>
      {:else}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div class="overflow-x-auto rounded-2xl border border-bordure bg-surface" role="region" tabindex="0" aria-label={t.questionnairesCriteresTitre}>
          <table class="ui-tableau min-w-[420px]">
            <thead>
              <tr>
                <th>{t.colCritere}</th>
                <th class="text-end">{t.colMoyenne}</th>
              </tr>
            </thead>
            <tbody>
              {#each data.exploitation.questionnaires.criteres as critere (critere.code)}
                <tr>
                  <td>{critere.libelle}</td>
                  <td class="text-end">{critere.moyenne}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>

        <GraphiqueBarres
          titre={t.questionnairesTendanceTitre}
          note={t.questionnairesTendanceNote}
          points={data.exploitation.questionnaires.serie.map((point) => ({
            libelle: point.libelle,
            valeur: point.valeur,
          }))}
          formatValeur={(valeur) => (valeur === 0 ? "—" : valeur.toFixed(1))}
          libelleDonnees={t.voirDonnees}
          enteteLibelle={t.colMois}
          enteteValeur={t.colMoyenne}
        />
      {/if}
    </section>

    <section class="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
      <Kpi libelle={t.fichesPolice} valeur={data.exploitation.fichesTotal} />
      <Kpi libelle={t.fichesVerifiees} valeur={data.exploitation.fichesVerifiees} />
      <Kpi libelle={t.tauxVerification} valeur={data.exploitation.fichesTaux} />
      <Kpi libelle={t.fichesManquantes} valeur={data.exploitation.fichesManquantes} />
      <Kpi libelle={t.tauxCouvertureFiches} valeur={data.exploitation.tauxCouvertureFiches} />
    </section>

    <section class="space-y-3">
      <h2 class="text-lg font-semibold">{t.nationalitesTitre}</h2>
      {#if data.exploitation.nationalites.length === 0}
        <p class="rounded-2xl border border-dashed border-bordure p-6 text-encre-douce">
          {t.aucuneDonnee}
        </p>
      {:else}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div class="overflow-x-auto rounded-2xl border border-bordure bg-surface" role="region" tabindex="0" aria-label={t.nationalitesTitre}>
          <table class="ui-tableau min-w-[420px]">
            <thead>
              <tr>
                <th>{t.colNationalite}</th>
                <th class="text-end">{t.colNombre}</th>
                <th class="text-end">{t.colPart}</th>
              </tr>
            </thead>
            <tbody>
              {#each data.exploitation.nationalites as nationalite (nationalite.nationalite)}
                <tr>
                  <td>{nationalite.nationalite}</td>
                  <td class="text-end">{nationalite.nombre}</td>
                  <td class="text-end">{nationalite.part}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
    </section>

    <section class="grid gap-4 sm:grid-cols-3">
      <Kpi libelle={t.sinistresTitre} valeur={data.exploitation.sinistresTotal} />
      <Kpi libelle={t.sinistresCout} valeur={data.exploitation.sinistresCoutEstime} />
      <Kpi libelle={t.sinistresIndemnises} valeur={data.exploitation.sinistresIndemnises} />
    </section>

    <section class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Kpi libelle={t.etatsLieux} valeur={data.exploitation.etatsTotal} />
      <Kpi libelle={t.etatsManquants} valeur={data.exploitation.etatsManquants} />
      <Kpi libelle={t.etatsDegrades} valeur={data.exploitation.etatsDegrades} />
      <Kpi libelle={t.coutRemplacement} valeur={data.exploitation.coutRemplacement} />
    </section>

    <section class="grid gap-4 sm:grid-cols-3">
      <Kpi libelle={t.stocksTitre} valeur={data.exploitation.stocksTotal} />
      <Kpi libelle={t.stocksRuptures} valeur={data.exploitation.stocksRuptures} ton={data.exploitation.stocksRuptures > 0 ? "danger" : "neutre"} />
      <Kpi libelle={t.stocksBas} valeur={data.exploitation.stocksBas} />
    </section>

    <section class="grid gap-4 sm:grid-cols-3">
      <Kpi libelle={t.entretiensTitre} valeur={data.exploitation.entretiensTotal} />
      <Kpi libelle={t.entretienCout} valeur={data.exploitation.entretienCout} />
      <Kpi libelle={t.objetsTrouvesTitre} valeur={data.exploitation.objetsTotal} note={`${data.exploitation.objetsTraites} ${t.objetsTraites.toLowerCase()}`} />
      <Kpi libelle={t.objetsFrais} valeur={data.exploitation.objetsFrais} />
    </section>

    <section class="space-y-3">
      <h2 class="text-lg font-semibold">{t.missionsTitre}</h2>
      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
        <Kpi libelle={t.colInterventions} valeur={data.exploitation.missions.total} />
        <Kpi libelle={t.missionsTerminees} valeur={data.exploitation.missions.terminees} />
        <Kpi libelle={t.missionsPreuvesRefusees} valeur={data.exploitation.missions.preuvesRefusees} ton={data.exploitation.missions.preuvesRefusees > 0 ? "danger" : "neutre"} />
        <Kpi libelle={t.missionsTauxRefus} valeur={data.exploitation.missions.tauxRefus} />
        <Kpi libelle={t.missionsDureeMoyenne} valeur={data.exploitation.missions.dureeMoyenne} />
        <Kpi libelle={t.missionsEcartMoyen} valeur={data.exploitation.missions.ecartMoyen} />
      </div>
    </section>

    <section class="space-y-3">
      <h2 class="text-lg font-semibold">{t.intervenantsTitre}</h2>
      {#if data.exploitation.intervenants.length === 0}
        <p class="rounded-2xl border border-dashed border-bordure p-6 text-encre-douce">
          {t.aucuneDonnee}
        </p>
      {:else}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div class="overflow-x-auto rounded-2xl border border-bordure bg-surface" role="region" tabindex="0" aria-label={t.intervenantsTitre}>
          <table class="ui-tableau min-w-[620px]">
            <thead>
              <tr>
                <th>{t.colIntervenant}</th>
                <th class="text-end">{t.colInterventions}</th>
                <th class="text-end">{t.colScore}</th>
                <th class="text-end">{t.colQualite}</th>
                <th class="text-end">{t.colPonctualite}</th>
              </tr>
            </thead>
            <tbody>
              {#each data.exploitation.intervenants as intervenant (intervenant.id)}
                <tr>
                  <td>{intervenant.nom}</td>
                  <td class="text-end">{intervenant.interventions}</td>
                  <td class="text-end">{intervenant.score}</td>
                  <td class="text-end">{intervenant.qualite}</td>
                  <td class="text-end">{intervenant.ponctualite}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
    </section>

    <section class="space-y-3">
      <h2 class="text-lg font-semibold">{t.incidentsTitre}</h2>
      {#if data.exploitation.incidents.length === 0}
        <p class="rounded-2xl border border-dashed border-bordure p-6 text-encre-douce">
          {t.aucunIncident}
        </p>
      {:else}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div class="overflow-x-auto rounded-2xl border border-bordure bg-surface" role="region" tabindex="0" aria-label={t.incidentsTitre}>
          <table class="ui-tableau min-w-[620px]">
            <thead>
              <tr>
                <th>{t.colReference}</th>
                <th>{t.colSujet}</th>
                <th>{t.colPriorite}</th>
                <th>{t.colLogement}</th>
                <th>{t.colDate}</th>
              </tr>
            </thead>
            <tbody>
              {#each data.exploitation.incidents as incident (incident.id)}
                <tr>
                  <td>{incident.ref}</td>
                  <td>{incident.sujet}</td>
                  <td>{incident.priorite}</td>
                  <td>{incident.logement}</td>
                  <td>{incident.creeLe}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
    </section>
  {/if}

  <section class="flex flex-wrap items-center gap-2 rounded-2xl border border-bordure bg-surface p-3 text-sm">
    <span class="font-medium">{t.exportsTitre}</span>
    <a class="ui-bouton ui-bouton--secondaire ui-bouton--petit" href={`/api/exports/reservations?${data.suffixeExport}`}>{t.resasCsv}</a>
    <a class="ui-bouton ui-bouton--secondaire ui-bouton--petit" href={`/api/exports/factures?${data.suffixeExport}`}>{t.facturesCsv}</a>
    <a class="ui-bouton ui-bouton--secondaire ui-bouton--petit" href={`/api/exports/paiements?${data.suffixeExport}`}>{t.paiementsCsv}</a>
    <a class="ui-bouton ui-bouton--secondaire ui-bouton--petit" href={`/api/exports/comptable?${data.suffixeExport}`}>{t.comptableCsv}</a>
    <a class="ui-bouton ui-bouton--secondaire ui-bouton--petit" href={`/api/exports/statistiques?${data.suffixeExport}`}>{t.statsCsv}</a>
    <a class="ui-bouton ui-bouton--secondaire ui-bouton--petit" href={`/api/exports/rapport-pdf?${data.suffixeExport}`}>{t.rapportPdf}</a>
    <form method="POST" action="?/partager" class="flex flex-wrap items-center gap-2">
      <input type="hidden" name="onglet" value={data.onglet} />
      {#if data.periodeType === "mois"}
        <input type="hidden" name="mois" value={data.ancre} />
      {:else if data.periodeType === "personnalisee"}
        <input type="hidden" name="periode" value="personnalisee" />
      {:else}
        <input type="hidden" name="periode" value={data.periodeType} />
        <input type="hidden" name="ancre" value={data.ancre} />
      {/if}
      {#if data.comparer === "n-1"}
        <input type="hidden" name="comparer" value="n-1" />
      {/if}
      <input type="hidden" name="debut" value={data.debut} />
      <input type="hidden" name="fin" value={data.fin} />
      {#if data.zone}
        <input type="hidden" name="zone" value={data.zone} />
      {/if}
      <button class="ui-bouton ui-bouton--secondaire ui-bouton--petit" type="submit">{t.partager}</button>
    </form>
    {#if data.lienPartage}
      <a class="ui-lien-action text-sm" href={data.lienPartage}>{t.lienPartage}</a>
    {/if}
    {#if form?.erreur}
      <p role="alert" class="text-sm text-danger">{form.erreur}</p>
    {/if}
  </section>
</main>
