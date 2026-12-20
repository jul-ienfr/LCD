<script lang="ts">
  import { page } from "$app/state";
  import { alternates } from "@/lib/i18n/alternates";
  import { LANGUES_PUBLIQUES } from "@/domain/page-publique";
  import { formaterMessage as tf } from "@/lib/i18n/message";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
  const t = $derived(data.t);

  const contactPublic = $derived(
    data.identite.emailContact ||
      data.identite.telephoneContact ||
      data.identite.adresseContact,
  );
  const sirenManquant = $derived(!data.editeur?.siren);
  const adresseManquante = $derived(!data.editeur?.adresse);
  const nomSite = $derived(data.identite.nom?.trim() || "LCD Parc");

  /** URL canonique : origine + chemin, sans paramètre de langue. */
  const canonique = $derived(`${page.url.origin}${page.url.pathname}`);
  const liensAlternates = $derived(alternates(canonique, LANGUES_PUBLIQUES));
</script>

<svelte:head>
  <link rel="canonical" href={canonique} />
  {#each liensAlternates.liens as lien (lien.hreflang)}
    <link rel="alternate" hreflang={lien.hreflang} href={lien.href} />
  {/each}
  <title>{tf(t.titreMeta, { nom: nomSite })}</title>
  <meta
    content={t.metaDescription}
    name="description"
  />
</svelte:head>

<main id="contenu" class="mx-auto flex w-full max-w-4xl flex-col gap-6 px-6 py-12">
  <header class="space-y-2">
    <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">
      {t.surtitre}
    </p>
    <h1 class="text-3xl font-semibold tracking-tight">{t.titre}</h1>
    <p class="text-encre-douce">
      {t.intro}
    </p>
  </header>

  <section class="ui-carte space-y-3">
    <h2 class="text-xl font-semibold">{t.editeurTitre}</h2>
    {#if !data.editeur}
      <p class="rounded-controle border border-bordure bg-fond px-4 py-3 text-sm text-encre-douce">
        {t.editeurAucun}
      </p>
    {:else}
      <dl class="grid gap-3 text-sm sm:grid-cols-2">
        <div><dt class="text-encre-faine">{t.denomination}</dt><dd class="font-medium">{data.editeur.nom}</dd></div>
        <div><dt class="text-encre-faine">{t.formeJuridique}</dt><dd>{data.editeur.natureLibelle}</dd></div>
        <div><dt class="text-encre-faine">{t.regimeFiscal}</dt><dd>{data.editeur.regimeLibelle}</dd></div>
        <div><dt class="text-encre-faine">{t.tva}</dt><dd>{data.editeur.tvaLibelle}</dd></div>
        <div>
          <dt class="text-encre-faine">{t.siren}</dt>
          <dd class={sirenManquant ? "text-encre-faine" : "tabular-nums"}>
            {data.editeur.siren ?? t.aCompleter}
          </dd>
        </div>
        <div>
          <dt class="text-encre-faine">{t.adresse}</dt>
          <dd class={adresseManquante ? "text-encre-faine" : ""}>
            {data.editeur.adresse ?? t.aCompleter}
          </dd>
        </div>
        {#if contactPublic}
          <div class="sm:col-span-2">
            <dt class="text-encre-faine">{t.contact}</dt>
            <dd class="flex flex-wrap gap-x-4 gap-y-1">
              {#if data.identite.emailContact}
                <a class="ui-lien-action" href={`mailto:${data.identite.emailContact}`}>
                  {data.identite.emailContact}
                </a>
              {/if}
              {#if data.identite.telephoneContact}
                <a
                  class="ui-lien-action"
                  href={`tel:${data.identite.telephoneContact.replace(/[^+0-9]/gu, "")}`}
                >
                  {data.identite.telephoneContact}
                </a>
              {/if}
              {#if data.identite.adresseContact}
                <span>{data.identite.adresseContact}</span>
              {/if}
            </dd>
          </div>
        {/if}
      </dl>
      {#if sirenManquant || adresseManquante}
        <p class="rounded-controle border border-bordure bg-fond px-4 py-3 text-sm text-encre-douce">
          {t.mentionsIncompletes}
        </p>
      {/if}
      {#if data.editeur.mentionsLegales}
        <div class="space-y-1 border-t border-bordure pt-3 text-sm">
          <h3 class="font-medium">{t.mentionsComplementaires}</h3>
          <p class="whitespace-pre-line text-encre-douce">{data.editeur.mentionsLegales}</p>
        </div>
      {/if}
    {/if}
  </section>

  <section class="ui-carte space-y-3">
    <h2 class="text-xl font-semibold">{t.mandatTitre}</h2>
    <p class="text-sm text-encre-douce">
      {t.mandatTexte1}
    </p>
    <p class="text-sm text-encre-douce">
      {t.mandatTexte2}
    </p>
    <p class="text-sm text-encre-douce">
      {t.mandatTexte3}
    </p>
  </section>

  <section class="ui-carte space-y-3">
    <h2 class="text-xl font-semibold">{t.cookiesTitre}</h2>
    <p class="text-sm text-encre-douce">
      {t.cookiesTexte1}
    </p>
    <p class="text-sm text-encre-douce">
      {t.cookiesTexte2}
    </p>
    <p class="text-sm text-encre-douce">
      {t.cookiesTexte3Debut}
      <a class="inline-flex min-h-11 items-center underline" href="/consentement">{t.cookiesLien}</a>{t.cookiesTexte3Fin}
    </p>
  </section>

  <section class="ui-carte space-y-3">
    <h2 class="text-xl font-semibold">{t.mediationTitre}</h2>
    <p class="text-sm text-encre-douce">
      {t.mediationTexte}
      {#if data.mediateur}
        {t.mediationDesigne}
        <strong>{data.mediateur.nom}</strong>{#if data.mediateur.adresse}
          , {data.mediateur.adresse}{/if}{#if data.mediateur.url}
          — <a class="ui-lien-action" href={data.mediateur.url} rel="noopener noreferrer">{data.mediateur.url}</a>{/if}.
      {:else}
        {t.mediationNonDesigne}
      {/if}
      {t.mediationSuite}
    </p>
    <p class="text-sm text-encre-douce">
      {t.mediationDisclaimer}
    </p>
  </section>

  <section class="ui-carte space-y-3">
    <h2 class="text-xl font-semibold">{t.rgpdTitre}</h2>
    <p class="text-sm text-encre-douce">
      {t.rgpdTexte1}
    </p>
    <ul class="list-disc space-y-1 ps-5 text-sm text-encre-douce">
      <li>{t.rgpdFactures}</li>
      <li>{t.rgpdJournaux}</li>
      <li>{t.rgpdSessions}</li>
      <li>{t.rgpdCartes}</li>
    </ul>
    <p class="text-sm text-encre-douce">
      {t.rgpdTexte2}
    </p>
  </section>

  <section class="ui-carte space-y-3">
    <h2 class="text-xl font-semibold">{t.editionTitre}</h2>
    <p class="text-sm text-encre-douce">
      {t.editionTexte1}
    </p>
    <p class="text-sm text-encre-douce">
      {t.editionTexte2}
    </p>
  </section>

  <footer class="flex flex-wrap items-center justify-between gap-3 text-sm text-encre-faine">
    <p>{tf(t.versionDu, { date: data.dateVersion })}</p>
    <div class="flex flex-wrap gap-4">
      <a class="ui-lien-action inline-flex min-h-11 min-w-11 items-center justify-center" href="/aide">{t.aide}</a>
      <a class="ui-lien-action inline-flex min-h-11 items-center" href="/">{t.retourAccueil}</a>
    </div>
  </footer>
</main>
