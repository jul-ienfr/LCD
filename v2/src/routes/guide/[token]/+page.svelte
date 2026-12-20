<script lang="ts">
  import type { ActionData, PageData } from "./$types";
  import WifiPartage from "@/lib/components/ui/wifi-partage.svelte";
  import { formaterMessage as tf } from "@/lib/i18n/message";

  let { data, form }: { data: PageData; form: ActionData } = $props();
  const t = $derived(data.t);

  const codeErreur = $derived(
    (form as { erreur?: string } | null)?.erreur ?? data.extraErreur,
  );
  const messageErreur = $derived.by(() => {
    const code = codeErreur;
    if (!code) return null;
    if (code === "extra") return t.erreurExtra;
    if (code === "reservation") return t.erreurReservation;
    if (code === "message") return t.erreurMessage;
    if (code === "inattendu") return t.erreurInattendue;
    return code;
  });
</script>

<svelte:head>
  {#if data.indisponible}
    <title>{t.titreIndisponible}</title>
  {:else}
    <title>{tf(t.titreMeta, { nom: data.logementNom })}</title>
  {/if}
  <meta name="robots" content="noindex, nofollow" />
</svelte:head>

{#if data.indisponible}
  <main id="contenu" class="mx-auto max-w-md space-y-4 px-4 py-16 text-center">
    <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">LCD Parc</p>
    <h1 class="text-2xl font-semibold tracking-tight">{t.indisponibleTitre}</h1>
    <p class="text-encre-douce">
      {#if data.indisponible === "invalide"}
        {t.lienInvalide}
      {:else if data.indisponible === "reservation"}
        {t.reservationIndisponible}
      {:else}
        {t.logementIndisponible}
      {/if}
    </p>
    <a class="ui-lien-action text-sm" href="/">{t.retourAccueil}</a>
  </main>
{:else}
  <main id="contenu" class="mx-auto max-w-2xl space-y-8 px-6 py-12">
    <header class="space-y-2 border-b border-bordure pb-6">
      <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">LCD Parc</p>
      <h1 class="text-3xl font-semibold tracking-tight">{t.titre} — {data.logementNom}</h1>
      <p class="text-encre-douce">
        {tf(t.sejourDu, { debut: data.debut, fin: data.fin })}
      </p>
    </header>

    <!-- T612 — Code d'accès actif (disparaît dès la révocation) -->
    {#if data.codeAcces}
      <section
        class="ui-carte space-y-2 border-2 border-encre"
        data-code-acces
        data-acces-code={data.codeAcces.code}
      >
        <h2 class="text-lg font-semibold">{t.codeTitre}</h2>
        <p class="font-mono text-4xl tracking-[0.3em]">{data.codeAcces.code}</p>
        <p class="text-sm text-encre-douce">
          {tf(t.codeValidite, {
            debut: data.codeAcces.valideDe.slice(0, 16).replace("T", " "),
            fin: data.codeAcces.valideA.slice(0, 16).replace("T", " "),
          })}
        </p>
      </section>
    {/if}

    <!-- T712 — Guide partenaire hébergé (Duve, Touch Stay…) -->
    {#if data.guidePartenaireUrl}
      <section class="ui-carte space-y-3">
        <h2 class="text-lg font-semibold">
          {data.guidePartenaireNom ?? t.partenaireTitre}
        </h2>
        <p class="text-encre-douce">
          {t.partenaireTexte}
        </p>
        <a
          class="ui-bouton ui-bouton--secondaire"
          href={data.guidePartenaireUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t.partenaireOuvrir}
        </a>
      </section>
    {/if}

    <!-- Informations pratiques -->
    <section class="ui-carte space-y-3">
      <h2 class="text-lg font-semibold">{t.infosTitre}</h2>
      {#if data.checkinHeure}
        <p><strong>{t.checkin}</strong> {tf(t.checkinAPartir, { heure: data.checkinHeure })}</p>
      {/if}
      {#if data.checkinInstructions}
        <p><strong>{t.consignesArrivee}</strong> {data.checkinInstructions}</p>
      {/if}
      {#if data.wifiSsid}
        <p>
          <strong>{t.wifi}</strong> {data.wifiSsid}{data.wifiPassword
            ? ` / ${data.wifiPassword}`
            : ""}
        </p>
      {/if}
      {#if data.wifiSsid && data.wifiPassword}
        <WifiPartage
          ssid={data.wifiSsid}
          qrUrl={data.wifiQrUrl}
          profilUrl={data.wifiProfilUrl}
          titre={t.wifiTitre}
          conseil={t.wifiConseil}
          iphone={t.wifiIphone}
          android={t.wifiAndroid}
        />
      {/if}
      {#if data.urgenceTel}
        <p>
          <strong>{t.urgence}</strong>
          <a class="ui-lien-action" href="tel:{data.urgenceTel}">{data.urgenceTel}</a>
        </p>
      {/if}
    </section>

    <!-- Sections du guide -->
    {#if data.sections.length > 0}
      {#each data.sections as section (section.section)}
        <section class="ui-carte space-y-2">
          {#if section.titre !== section.libelle}
            <p class="text-xs font-medium uppercase tracking-widest text-encre-faine">
              {section.libelle}
            </p>
          {/if}
          <h2 class="text-lg font-semibold">{section.titre}</h2>
          <p class="whitespace-pre-wrap text-encre-douce">{section.corps}</p>
        </section>
      {/each}
    {/if}

    {#if data.recommandations.length > 0}
      <section class="ui-carte space-y-3">
        <div>
          <h2 class="text-lg font-semibold">{t.adressesTitre}</h2>
          <p class="text-sm text-encre-douce">
            {t.adressesTexte}
          </p>
        </div>
        <ul class="divide-y divide-bordure">
          {#each data.recommandations as lieu (lieu.id)}
            <li class="space-y-1 py-3 text-sm">
              <p class="font-medium">
                {lieu.nom}
                <span class="text-xs font-normal text-encre-faine">· {lieu.categorie}</span>
              </p>
              {#if lieu.description}
                <p class="text-encre-douce">{lieu.description}</p>
              {/if}
              {#if lieu.adresse}
                <p class="text-xs text-encre-faine">{lieu.adresse}</p>
              {/if}
              {#if lieu.url}
                <a class="text-xs underline" href={lieu.url} target="_blank" rel="noreferrer">
                  {t.adresseSite}
                </a>
              {/if}
            </li>
          {/each}
        </ul>
      </section>
    {/if}

    <!-- T608 — Demandes d'extras : formulaire natif, sans JavaScript -->
    <section class="ui-carte space-y-4" id="extras">
      <div>
        <h2 class="text-lg font-semibold">{t.extraTitre}</h2>
        <p class="mt-1 text-sm text-encre-douce">
          {t.extraIntro}
        </p>
      </div>

      {#if data.extraOk}
        <p class="ui-alerte ui-alerte--ok" role="status">
          {t.extraOk}
        </p>
      {/if}
      {#if messageErreur}
        <p class="ui-alerte ui-alerte--danger" role="alert">
          {messageErreur}
        </p>
      {/if}

      <form method="POST" action="?/extra" class="space-y-4">
        <div>
          <label class="ui-label" for="type">{t.extraType}</label>
          <select class="ui-champ" id="type" name="type" required>
            {#each data.types as type (type.valeur)}
              <option value={type.valeur}>{type.libelle}</option>
            {/each}
          </select>
        </div>
        <div>
          <label class="ui-label" for="message">
            {t.extraPrecisions}
          </label>
          <textarea
            class="ui-champ"
            id="message"
            name="message"
            rows="3"
            maxlength="1000"
            placeholder={t.extraPlaceholder}
          ></textarea>
        </div>
        <button class="ui-bouton ui-bouton--primaire" type="submit">
          {t.extraEnvoyer}
        </button>
      </form>

      {#if data.demandes.length > 0}
        <div class="space-y-2">
          <h3 class="text-sm font-semibold uppercase tracking-widest text-encre-faine">
            {t.demandesTitre}
          </h3>
          <ul class="space-y-2">
            {#each data.demandes as demande (demande.id)}
              <li class="rounded border border-bordure p-3 text-sm">
                <p class="font-medium">
                  {demande.libelle} — {demande.prixFormatte}
                </p>
                <p class="text-encre-douce">{demande.libelleStatut}</p>
                {#if demande.motifRefus}
                  <p class="text-xs text-encre-faine">{demande.motifRefus}</p>
                {/if}
              </li>
            {/each}
          </ul>
        </div>
      {/if}
    </section>

    <section class="ui-carte space-y-3" id="message">
      <div>
        <h2 class="text-lg font-semibold">{t.messageTitre}</h2>
        <p class="text-sm text-encre-douce">
          {t.messageIntro}
        </p>
      </div>
      {#if data.messageOk}
        <p class="ui-alerte ui-alerte--ok" role="status">
          {t.messageOk}
        </p>
      {/if}
      <form method="POST" action="?/message" class="space-y-3">
        <label class="space-y-2">
          <span class="ui-label">{t.messageLabel}</span>
          <textarea
            class="ui-champ min-h-24"
            name="messageHote"
            rows="4"
            maxlength="2000"
            required
          ></textarea>
        </label>
        <button class="ui-bouton" type="submit">{t.messageEnvoyer}</button>
      </form>
    </section>

    <footer class="text-center text-sm text-encre-faine">
      <p>{t.pied}</p>
    </footer>
  </main>
{/if}