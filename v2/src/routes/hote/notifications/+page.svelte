<script lang="ts">
  import type { PageData } from "./$types";
  import { formaterMessage as tf } from "@/lib/i18n/message";

  let { data }: { data: PageData } = $props();

  const t = $derived(data.t);

  const libelles = $derived<Record<string, string>>({
    message: t.notifTypeMessage,
    brouillon: t.notifTypeBrouillon,
    reservation: t.notifTypeReservation,
    paiement: t.notifTypePaiement,
  });
</script>

<svelte:head>
  <title>{t.notifTitrePage}</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-4xl space-y-8 px-6 py-12">
  <header class="space-y-2">
    <h1 class="text-3xl font-semibold tracking-tight">{t.notifTitre}</h1>
    <p class="text-encre-douce">
      {tf(t.notifResume, { n: data.total }, data.langue)}
    </p>
    <a class="ui-lien-action text-sm" href="/hote/installation">
      {t.notifInstaller}
    </a>
  </header>

  <div class="flex flex-wrap gap-2 text-sm" role="group" aria-label={t.notifFiltrer}>
    <a
      class="ui-etiquette-ui"
      class:ui-etiquette-ui--accent={!data.typeFiltre}
      href="/hote/notifications"
      aria-current={!data.typeFiltre ? "page" : undefined}
    >{t.notifTous} : {data.totalGlobal}</a>
    {#each Object.entries(data.parType) as [type, nombre] (type)}
      <a
        class="ui-etiquette-ui"
        class:ui-etiquette-ui--accent={data.typeFiltre === type}
        href="/hote/notifications?type={type}"
        aria-current={data.typeFiltre === type ? "page" : undefined}
      >{libelles[type] ?? type} : {nombre}</a>
    {/each}
  </div>

  {#if data.notifications.length === 0}
    <p class="ui-carte border-dashed text-encre-douce">
      {t.notifRien}
    </p>
  {:else}
    <ul class="space-y-3">
      {#each data.notifications as notification, index (notification.href + notification.libelle + index)}
        <li class="ui-carte flex flex-wrap items-start justify-between gap-3">
          <div class="space-y-1">
            <p class="font-semibold">{notification.libelle}</p>
            <p class="text-sm text-encre-douce">{notification.detail}</p>
          </div>
          <div class="flex flex-col items-end gap-1 text-sm">
            <span class="ui-etiquette-ui">{libelles[notification.type] ?? notification.type}</span>
            {#if notification.date}<span class="text-encre-faine">{notification.date.slice(0, 16).replace("T", " ")}</span>{/if}
            <a class="ui-lien-action" href={notification.href}>{t.notifTraiter}</a>
          </div>
        </li>
      {/each}
    </ul>
  {/if}

  {#if data.pages > 1}
    <nav aria-label={t.notifPagination} class="flex flex-wrap items-center gap-3 text-sm">
      {#if data.lienPrecedent}
        <a class="ui-bouton ui-bouton--secondaire ui-bouton--petit" href={data.lienPrecedent} rel="prev">{t.notifPrecedent}</a>
      {/if}
      <span class="text-encre-faine">
        {tf(t.notifPage, { page: data.pageCourante, pages: data.pages, n: data.total }, data.langue)}
      </span>
      {#if data.lienSuivant}
        <a class="ui-bouton ui-bouton--secondaire ui-bouton--petit" href={data.lienSuivant} rel="next">{t.notifSuivant}</a>
      {/if}
    </nav>
  {/if}

  <p class="text-sm">
    <a class="ui-lien-action" href="/hote/messages/fils">← {t.titre}</a>
  </p>
</main>
