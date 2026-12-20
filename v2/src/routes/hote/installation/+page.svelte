<script lang="ts">
  import { formaterMessage as tf } from "@/lib/i18n/message";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
  const t = $derived(data.t);
  const textesPwa = $derived(
    JSON.stringify({
      installee: t.pwaInstallee,
      nonSupportees: t.pwaNonSupportees,
      activees: t.pwaActivees,
      activeesAppareil: t.pwaActiveesAppareil,
      notifCorps: t.pwaNotifCorps,
      refusees: t.pwaRefusees,
      nonActivees: t.pwaNonActivees,
    }),
  );
</script>

<svelte:head>
  <title>{t.titrePage}</title>
  <script src="/pwa.js" defer></script>
</svelte:head>

<main
  id="contenu"
  class="mx-auto max-w-2xl space-y-8 px-6 py-12"
  data-pwa-textes={textesPwa}
>
  <header class="space-y-2">
    <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">
      {t.surtitre}
    </p>
    <h1 class="text-3xl font-semibold tracking-tight">
      {t.titre}
    </h1>
    <p class="text-encre-douce">
      {t.description}
    </p>
  </header>

  <section class="ui-carte space-y-4">
    <h2 class="text-lg font-semibold">{t.installerTitre}</h2>
    <p class="text-sm text-encre-douce">
      {t.installerAide}
    </p>
    <button
      class="ui-bouton ui-bouton--primaire"
      type="button"
      data-pwa-installer
      hidden
    >
      {t.installerBouton}
    </button>
  </section>

  <section class="ui-carte space-y-4">
    <h2 class="text-lg font-semibold">{t.notificationsTitre}</h2>
    <p class="text-sm text-encre-douce">
      {t.notificationsAide}
    </p>
    <button
      class="ui-bouton ui-bouton--secondaire"
      type="button"
      data-pwa-notifications
    >
      {t.notificationsBouton}
    </button>
  </section>

  <p class="text-sm text-encre-douce" data-pwa-statut role="status">
    {t.statut}
  </p>

  <p class="text-xs text-encre-faine">
    {tf(t.connecte, { email: data.email }, data.langue)}
  </p>

  <a class="ui-lien-action text-sm" href="/hote">{t.retour}</a>
</main>
