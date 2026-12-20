
  <script lang="ts">
  import { formaterMessage as tf } from "@/lib/i18n/message";
  
  
  import type { ActionData, PageData } from "./$types";
  import { formaterEuros } from "@/lib/format";

  let { data, form }: { data: PageData; form: ActionData } = $props();
  const t = $derived(data.t);
  const statuts = $derived(data.statuts);
  const statutElectroniqueLibelle = $derived(
    data.facture.statutElectronique === "emise"
      ? t.feStatutEmise
      : data.facture.statutElectronique === "echec"
        ? t.feStatutEchec
        : data.facture.statutElectronique === "annulee"
          ? t.feStatutAnnulee
          : t.feStatutNonEmise,
  );
</script>

<svelte:head>
  <title>{data.facture.numero} — {t.facture}</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-3xl space-y-6 px-6 py-12 print:max-w-none print:px-0 print:py-0">
  <div class="flex flex-wrap items-center justify-between gap-3 print:hidden">
    <a class="ui-lien-action text-sm" href="/hote/factures">{t.retourAuxFactures}</a>
    <div class="flex flex-wrap items-center gap-3">
      <a class="ui-bouton ui-bouton--secondaire ui-bouton--petit" download href={`/api/factures/${data.facture.id}/pdf`}>PDF</a>
      <a class="ui-bouton ui-bouton--secondaire ui-bouton--petit" download href={`/api/factures/${data.facture.id}/factur-x`}>Factur-X</a>
      <a class="ui-bouton ui-bouton--secondaire ui-bouton--petit" href={`/hote/factures/${data.facture.id}/litige`}>{t.litige}</a>
      <span class="text-xs text-encre-faine">{t.imprimer}</span>
    </div>
  </div>

  {#if form?.message}
    <p class:ui-alerte--danger={!form.ok} class:ui-alerte--succes={form.ok} class="ui-alerte print:hidden" role={form.ok ? "status" : "alert"}>{form.message}</p>
  {/if}

  <div class="flex flex-wrap gap-2 print:hidden">
    {#each data.transitions as statut (statut)}
      <form method="POST" action="?/statut">
        <input type="hidden" name="factureId" value={data.facture.id} />
        <input type="hidden" name="statut" value={statut} />
        <button class="ui-bouton ui-bouton--secondaire ui-bouton--petit" type="submit">{t.statuts[statut] ?? statut}</button>
      </form>
    {/each}
  </div>

  <article class="space-y-8 rounded-carte border border-bordure bg-surface p-8 shadow-carte print:rounded-none print:border-0 print:p-0 print:shadow-none">
    <header class="flex flex-wrap items-start justify-between gap-6 border-b border-bordure pb-6">
      <div>
        <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">{t.facture}</p>
        <h1 class="mt-1 break-all font-mono text-2xl font-semibold">{data.facture.numero}</h1>
        <p class="mt-2 text-sm text-encre-douce">{tf(t.emiseLe, { date: data.facture.dateEmission }, data.langue)}{data.facture.echeance ? ` · ${tf(t.echeanceLe, { date: data.facture.echeance }, data.langue)}` : ""}</p>
      </div>
      <div class="text-end text-sm text-encre-douce">
        <p class="font-semibold text-encre">{data.tenant.nom}</p>
        <p>{t.conciergerie}</p>
        {#if data.tenant.siren}<p class="font-mono text-xs">SIREN {data.tenant.siren}</p>{/if}
        {#if data.tenant.adresse}<p class="mt-1">{data.tenant.adresse}</p>{/if}
      </div>
    </header>

    <section class="grid gap-6 sm:grid-cols-2">
      <div>
        <h2 class="text-sm font-semibold uppercase tracking-wide text-encre-faine">{t.client}</h2>
        <p class="mt-1 font-medium">{data.facture.clientNom}</p>
        {#if data.facture.clientEmail}<p class="break-all text-sm text-encre-douce">{data.facture.clientEmail}</p>{/if}
      </div>
      <div class="sm:text-end">
        <h2 class="text-sm font-semibold uppercase tracking-wide text-encre-faine">{t.statut}</h2>
        <p class="mt-1 font-medium">{statuts[data.facture.statut] ?? data.facture.statut}</p>
      </div>
    </section>

    <table class="ui-tableau w-full border-collapse text-sm">
      <thead><tr><th>{t.designationCol}</th><th class="text-end">{t.qte}</th><th class="text-end">{t.pu}</th><th class="text-end">{t.total}</th></tr></thead>
      <tbody>
        {#each data.facture.lignes as ligne (ligne.id)}
          <tr>
            <td>{ligne.designation}</td>
            <td class="text-end">{ligne.quantite}</td>
            <td class="text-end">{formaterEuros(ligne.prixUnitaireCentimes)}</td>
            <td class="text-end">{formaterEuros(ligne.totalCentimes)}</td>
          </tr>
        {/each}
      </tbody>
    </table>

    <section class="ms-auto max-w-xs space-y-1 text-sm">
      <div class="flex justify-between"><span class="text-encre-douce">{t.totalHt}</span><span>{formaterEuros(data.facture.montantHtCentimes)}</span></div>
      <div class="flex justify-between"><span class="text-encre-douce">{t.tvaLigne}</span><span>{formaterEuros(data.facture.tvaCentimes)}</span></div>
      <div class="flex justify-between"><span class="text-encre-douce">{t.taxeLigne}</span><span>{formaterEuros(data.facture.taxeSejourCentimes)}</span></div>
      <div class="flex justify-between border-t border-bordure pt-2 text-base font-semibold"><span>{t.totalTtc}</span><span>{formaterEuros(data.facture.montantTtcCentimes)}</span></div>
      {#if data.paiements.length > 0}
        <div class="flex justify-between pt-2"><span class="text-encre-douce">{t.dejaPaye}</span><span>{formaterEuros(data.totalPaye)}</span></div>
        {#if data.totalRembourse > 0}
          <div class="flex justify-between"><span class="text-encre-douce">{t.totalRembourse}</span><span>−{formaterEuros(data.totalRembourse)}</span></div>
        {/if}
        <div class="flex justify-between font-medium"><span>{t.resteAPayer}</span><span>{formaterEuros(data.reste)}</span></div>
      {/if}
    </section>

    {#if data.facture.notes}
      <section class="border-t border-bordure pt-4 text-sm text-encre-douce">
        <h2 class="font-semibold text-encre">{t.notes}</h2>
        <p class="mt-1 whitespace-pre-line">{data.facture.notes}</p>
      </section>
    {/if}

    <footer class="border-t border-bordure pt-4 text-xs text-encre-faine">
      <p>{t.piedFacture}</p>
      {#if data.tenant.mentionsLegales}<p class="mt-2 whitespace-pre-line">{data.tenant.mentionsLegales}</p>{/if}
      {#if data.tenant.mediation}<p class="mt-2">{data.tenant.mediation}</p>{/if}
    </footer>
  </article>

  <section class="ui-carte space-y-3 print:hidden">
    <h2 class="text-lg font-semibold">{t.feTitre}</h2>
    <p class="text-sm text-encre-douce">
      {t.feStatut} : <span class="font-semibold">{statutElectroniqueLibelle}</span>
      {#if data.facture.formatElectronique}
        · {t.feFormat} : <span class="font-mono">{data.facture.formatElectronique}</span>
      {/if}
    </p>
    {#if data.facture.electroniqueDerniereErreur}
      <p class="text-sm text-alerte">
        {tf(t.feEchec, { erreur: data.facture.electroniqueDerniereErreur }, data.langue)}
      </p>
    {/if}
    <div class="flex flex-wrap gap-2">
      {#if data.peutEmettreElectronique}
        <form method="POST" action="?/emettreElectronique">
          <input type="hidden" name="factureId" value={data.facture.id} />
          <button class="ui-bouton ui-bouton--primaire ui-bouton--petit" type="submit">
            {data.peutRejouerElectronique ? t.feRejouer : t.feEmettre}
          </button>
        </form>
      {/if}
      {#if data.facture.fichierElectronique}
        <a
          class="ui-bouton ui-bouton--secondaire ui-bouton--petit"
          download
          href={`/api/factures/${data.facture.id}/electronique`}
        >
          {t.feTelecharger}
        </a>
      {/if}
    </div>
  </section>

  <section class="ui-carte space-y-4 print:hidden">
    <div>
      <h2 class="text-lg font-semibold">{t.paiements}</h2>
      <p class="text-sm text-encre-douce">{data.totalPaye > 0 ? tf(t.encaisses, { paye: formaterEuros(data.totalPaye), reste: formaterEuros(data.reste) }, data.langue) : t.aucunEncaissement}</p>
    </div>
    {#if data.paiements.length > 0}
      <ul class="divide-y divide-bordure">
        {#each data.paiements as p (p.id)}
          <li class="space-y-2 py-3 text-sm">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p class="font-medium">
                  {#if p.type === "remboursement"}
                    <span class="text-red-700">{t.remboursement}</span> · −{formaterEuros(p.montantCentimes)}
                  {:else}
                    {p.mode} · {formaterEuros(p.montantCentimes)}
                  {/if}
                </p>
                <p class="text-encre-faine">{p.date}{p.reference ? ` · ${p.reference}` : ""}{p.motif ? ` · ${p.motif}` : ""}{p.notes ? ` · ${p.notes}` : ""}</p>
              </div>
              <span class="font-mono text-xs text-encre-faine">{p.ref}</span>
            </div>
            {#if p.type !== "remboursement" && p.remboursableCentimes > 0}
              {#if p.crypto}
                <p class="text-xs text-encre-faine">{t.remboursementCryptoManuel}</p>
              {:else}
                <details>
                  <summary class="cursor-pointer text-xs underline">{t.rembourser} · {tf(t.remboursable, { montant: formaterEuros(p.remboursableCentimes) }, data.langue)}</summary>
                  <form method="POST" action="?/rembourser" class="mt-2 grid gap-2 sm:grid-cols-3">
                    <input type="hidden" name="factureId" value={data.facture.id} />
                    <input type="hidden" name="paiementId" value={p.id} />
                    <input type="hidden" name="refRemboursement" value={data.refRemboursement} />
                    <label class="ui-champ-groupe"><span class="ui-label">{t.montantRemboursement}</span><input class="ui-champ" name="montantRemboursementEuros" inputmode="decimal" required /></label>
                    <label class="ui-champ-groupe sm:col-span-2"><span class="ui-label">{t.motifRemboursement}</span><input class="ui-champ" name="motifRemboursement" required minlength="2" maxlength="500" /></label>
                    <div><button class="ui-bouton ui-bouton--secondaire ui-bouton--petit" type="submit">{t.rembourser}</button></div>
                  </form>
                </details>
              {/if}
            {/if}
          </li>
        {/each}
      </ul>
    {/if}

    {#if data.facture.statut === "emise" && data.reste > 0}
      <form method="POST" action="?/paiement" class="space-y-3 border-t border-bordure pt-4">
        <input type="hidden" name="factureId" value={data.facture.id} />
        <input type="hidden" name="ref" value={data.refPaiement} />
        <h3 class="text-sm font-semibold">{t.encaisser}</h3>
        <p class="text-sm text-encre-douce">{t.encaisserAide}</p>
        <div class="grid gap-3 sm:grid-cols-2">
          <label class="ui-champ-groupe"><span class="ui-label">{t.montant}</span><input class="ui-champ" name="montantEuros" inputmode="decimal" defaultValue={data.resteFormate.replace(" €", "")} required /></label>
          <label class="ui-champ-groupe"><span class="ui-label">{t.mode}</span>
            <select class="ui-champ" name="mode">
              <option value="virement">{t.virement}</option>
              <option value="cb">{t.cb}</option>
              <option value="especes">{t.especes}</option>
              <option value="cheque">{t.cheque}</option>
              <option value="stripe">{t.stripe}</option>
              <option value="crypto">{t.crypto}</option>
            </select>
          </label>
          <label class="ui-champ-groupe"><span class="ui-label">{t.datePaiement}</span><input class="ui-champ" type="date" name="datePaiement" defaultValue={data.aujourdHui} required /></label>
          <label class="ui-champ-groupe"><span class="ui-label">{t.reference}</span><input class="ui-champ" name="reference" /></label>
        </div>
        <div class="grid gap-3 sm:grid-cols-3">
          <label class="ui-champ-groupe"><span class="ui-label">{t.actifCrypto}</span>
            <select class="ui-champ" name="cryptoActif">
              <option value="BTC">BTC</option>
              <option value="LIGHTNING">Lightning</option>
              <option value="ETH">ETH</option>
              <option value="USDT">USDT</option>
              <option value="USDC">USDC</option>
              <option value="EURC">EURC</option>
            </select>
          </label>
          <label class="ui-champ-groupe"><span class="ui-label">{t.reseauCrypto}</span>
            <select class="ui-champ" name="cryptoReseau">
              <option value="bitcoin">Bitcoin</option>
              <option value="lightning">Lightning</option>
              <option value="ethereum">Ethereum</option>
              <option value="polygon">Polygon</option>
              <option value="tron">Tron</option>
              <option value="solana">Solana</option>
            </select>
          </label>
          <label class="ui-champ-groupe"><span class="ui-label">{t.montantCrypto}</span><input class="ui-champ" name="cryptoMontant" inputmode="decimal" placeholder="0.001" /></label>
          <label class="ui-champ-groupe"><span class="ui-label">{t.tauxEur}</span><input class="ui-champ" name="cryptoTauxEur" inputmode="decimal" placeholder="95000" /></label>
          <label class="ui-champ-groupe"><span class="ui-label">{t.txid}</span><input class="ui-champ" name="cryptoTxid" /></label>
        </div>
        <label class="ui-champ-groupe"><span class="ui-label">{t.notes}</span><input class="ui-champ" name="notes" /></label>
        <button class="ui-bouton ui-bouton--primaire" type="submit">{t.enregistrerPaiement}</button>
      </form>
    {:else if data.facture.statut === "brouillon"}
      <p role="status" class="ui-alerte ui-alerte--alerte">{t.emettrePourPayer}</p>
    {:else if data.facture.statut === "payee"}
      <p role="status" class="ui-alerte ui-alerte--succes">{t.soldee}</p>
    {/if}
  </section>

  <section class="ui-carte space-y-4 print:hidden">
    <div>
      <h2 class="text-lg font-semibold">{t.partage}</h2>
      <p class="text-sm text-encre-douce">{t.partageAide}</p>
    </div>
    {#if data.lienClient}
      <label class="ui-champ-groupe">
        <span class="ui-label">{t.lienFacture}</span>
        <input class="ui-champ font-mono text-xs" readonly value={data.lienClient} />
      </label>
      <a class="ui-bouton ui-bouton--secondaire" href={data.lienClient} target="_blank" rel="noreferrer">{t.ouvrirClient}</a>
      <form method="POST" action="?/envoyer" class="space-y-3 border-t border-bordure pt-4">
        <input type="hidden" name="factureId" value={data.facture.id} />
        <h3 class="text-sm font-semibold">{t.envoyerEmail}</h3>
        {#if !data.emailConfigured}
          <p role="status" class="ui-alerte ui-alerte--alerte">{t.smtpOff}</p>
        {/if}
        <label class="ui-champ-groupe"><span class="ui-label">{t.destinataire}</span><input class="ui-champ" type="email" name="email" defaultValue={data.facture.clientEmail ?? ""} required /></label>
        <div class="flex flex-wrap gap-2">
          <button class="ui-bouton ui-bouton--primaire" type="submit">{t.envoyer}</button>
          {#if data.facture.statut === "emise" && data.reste > 0}
            <button class="ui-bouton ui-bouton--secondaire" type="submit" name="type" value="relance">{t.relancerEmail}</button>
          {/if}
        </div>
      </form>
    {:else}
      <p role="status" class="ui-alerte ui-alerte--alerte">{t.emettrePourLien}</p>
    {/if}
  </section>
</main>
