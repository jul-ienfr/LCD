<script lang="ts">
  import { page } from "$app/state";
  import type { PageData } from "./$types";
  import { formaterDate, formaterEuros } from "@/lib/i18n/formater";
  import { formaterMessage } from "@/lib/i18n/message";

  let { data }: { data: PageData } = $props();
  const paiement = $derived(page.url.searchParams.get("paiement"));
  const t = $derived(data.t);
  const euros = (centimes: number) => formaterEuros(centimes, data.langue);
  const tf = (modele: string, valeurs: Record<string, string | number>) =>
    formaterMessage(modele, valeurs, data.langue);
</script>

<svelte:head>
  <title>{t.titre} — LCD Parc</title>
  <meta name="robots" content="noindex, nofollow" />
</svelte:head>

{#if data.indisponible}
  <main id="contenu" class="mx-auto max-w-md space-y-4 px-4 py-16 text-center">
    <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">LCD Parc</p>
    <h1 class="text-2xl font-semibold tracking-tight">{t.indisponibleTitre}</h1>
    <p class="text-encre-douce">
      {data.indisponible === "invalide" ? t.lienInvalide : t.factureIndisponible}
    </p>
    <a class="ui-lien-action text-sm" href="/">{t.retourAccueil}</a>
  </main>
{:else if data.facture}
  <main id="contenu" class="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6 sm:py-12">
    <header class="flex flex-wrap items-start justify-between gap-4 border-b border-bordure pb-5">
      <div>
        <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">{t.titre}</p>
        <h1 class="mt-1 break-all font-mono text-xl font-semibold sm:text-2xl">{data.facture.numero}</h1>
        <p class="mt-2 text-sm text-encre-douce">
          {tf(t.emiseLe, { date: formaterDate(data.facture.dateEmission, data.langue) })}
          {data.facture.echeance
            ? ` · ${tf(t.echeance, { date: formaterDate(data.facture.echeance, data.langue) })}`
            : ""}
        </p>
        <a class="ui-bouton ui-bouton--secondaire mt-3" download href={`/api/factures/${data.facture.id}/pdf?t=${encodeURIComponent(data.token)}`}>
          {t.telechargerPdf}
        </a>
      </div>
      <div class="text-start text-sm text-encre-douce sm:text-end">
        <p class="font-semibold text-encre">{data.tenant.nom}</p>
        <p>{t.conciergerie}</p>
        {#if data.tenant.siren}<p class="font-mono text-xs">SIREN {data.tenant.siren}</p>{/if}
        {#if data.tenant.adresse}<p class="mt-1">{data.tenant.adresse}</p>{/if}
      </div>
    </header>

    {#if paiement === "ok"}<p role="status" class="ui-alerte ui-alerte--succes">{t.paiementOk}</p>{/if}
    {#if paiement === "annule"}<p role="status" class="ui-alerte ui-alerte--alerte">{t.paiementAnnule}</p>{/if}
    {#if paiement === "erreur"}<p role="alert" class="ui-alerte ui-alerte--danger">{t.paiementErreur}</p>{/if}

    <section class="grid gap-4 sm:grid-cols-2">
      <div class="ui-carte">
        <h2 class="text-sm font-semibold uppercase tracking-wide text-encre-faine">{t.client}</h2>
        <p class="mt-1 font-medium">{data.facture.clientNom}</p>
        {#if data.facture.clientEmail}<p class="break-all text-sm text-encre-douce">{data.facture.clientEmail}</p>{/if}
      </div>
      <div class="ui-carte">
        <h2 class="text-sm font-semibold uppercase tracking-wide text-encre-faine">{t.statut}</h2>
        <p class="mt-1 font-medium">{data.facture.statutLibelle}</p>
        <p class="text-sm text-encre-douce">{tf(t.resteAPayer, { montant: euros(data.reste) })}</p>
      </div>
    </section>

    <section class="ui-carte">
      <h2 class="text-lg font-semibold">{t.detail}</h2>
      <ul class="mt-3 divide-y divide-bordure">
        {#each data.facture.lignes as ligne (ligne.id)}
          <li class="py-3">
            <div class="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p class="font-medium">{ligne.designation}</p>
                <p class="text-sm text-encre-douce">{ligne.quantite} × {euros(ligne.prixUnitaireCentimes)}</p>
              </div>
              <p class="font-medium">{euros(ligne.totalCentimes)}</p>
            </div>
          </li>
        {/each}
      </ul>
      <dl class="ms-auto mt-4 max-w-xs space-y-1 border-t border-bordure pt-4 text-sm">
        <div class="flex justify-between gap-4"><dt class="text-encre-douce">{t.totalHt}</dt><dd>{euros(data.facture.montantHtCentimes)}</dd></div>
        <div class="flex justify-between gap-4"><dt class="text-encre-douce">{t.tva}</dt><dd>{euros(data.facture.tvaCentimes)}</dd></div>
        <div class="flex justify-between gap-4"><dt class="text-encre-douce">{t.taxeSejour}</dt><dd>{euros(data.facture.taxeSejourCentimes)}</dd></div>
        <div class="flex justify-between gap-4 border-t border-bordure pt-2 text-base font-semibold"><dt>{t.totalTtc}</dt><dd>{euros(data.facture.montantTtcCentimes)}</dd></div>
        {#if data.paiements.length > 0}
          <div class="flex justify-between gap-4 pt-2"><dt class="text-encre-douce">{t.dejaPaye}</dt><dd>{euros(data.totalPaye)}</dd></div>
          <div class="flex justify-between gap-4 font-medium"><dt>{t.resteAPayer}</dt><dd>{euros(data.reste)}</dd></div>
        {/if}
      </dl>
    </section>

    {#if data.paiements.length > 0}
      <section class="ui-carte">
        <h2 class="text-lg font-semibold">{t.paiementsRecus}</h2>
        <ul class="mt-3 divide-y divide-bordure">
          {#each data.paiements as p (p.id)}
            <li class="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
              <span>{formaterDate(p.date, data.langue)} · {p.mode}{p.reference ? ` · ${p.reference}` : ""}</span>
              <span class="font-medium">{euros(p.montantCentimes)}</span>
            </li>
          {/each}
        </ul>
      </section>
    {/if}

    {#if data.stripeConfigured && data.facture.statut === "emise" && data.reste > 0}
      <section class="ui-carte">
        <h2 class="text-lg font-semibold">{t.payerEnLigne}</h2>
        <p class="mt-1 text-sm text-encre-douce">{tf(t.paiementSecurise, { montant: euros(data.reste) })}</p>
        <form method="POST" action="?/payer" class="mt-4">
          <input type="hidden" name="token" value={data.token} />
          <button class="ui-bouton ui-bouton--primaire" type="submit">{tf(t.payerMontant, { montant: euros(data.reste) })}</button>
        </form>
      </section>
    {/if}

    <footer class="border-t border-bordure pt-4 text-xs text-encre-faine">
      <p>{t.pied}</p>
      {#if data.tenant.mentionsLegales}<p class="mt-2 whitespace-pre-line">{data.tenant.mentionsLegales}</p>{/if}
      {#if data.tenant.mediation}<p class="mt-2">{data.tenant.mediation}</p>{/if}
    </footer>
  </main>
{/if}