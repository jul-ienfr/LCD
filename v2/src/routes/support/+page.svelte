<script lang="ts">
  import { formaterMessage as tf } from "@/lib/i18n/message";
  import type { ActionData, PageData } from "./$types";

  let { data, form }: { data: PageData; form: ActionData } = $props();

  const statuts = $derived(data.statuts);
  const t = $derived(data.t);
  const langue = $derived(data.langue);

  function messageAction(valeur: { code?: string; message?: string } | null): string {
    if (!valeur) return "";
    if (valeur.code && valeur.code !== "metier") {
      return (t as unknown as Record<string, string>)[valeur.code] ?? valeur.message ?? "";
    }
    return valeur.message ?? "";
  }
</script>

<svelte:head>
  <title>{data.estStaff ? t.titrePageStaff : t.titrePageClient}</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-4xl space-y-8 px-6 py-12">
  <header class="flex flex-wrap items-end justify-between gap-4">
    <div class="space-y-2">
      <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">{t.surtitre}</p>
      <h1 class="text-3xl font-semibold tracking-tight">{data.estStaff ? t.titreStaff : t.titreClient}</h1>
      <p class="text-encre-douce">{tf(t.resume, { n: data.tickets.length, email: data.email }, langue)}</p>
    </div>
    <div class="flex flex-wrap items-center gap-3">
      <a class="ui-lien-action text-sm" href="/hote/securite">{t.securite}</a>
      <form method="POST" action="/logout"><button class="ui-bouton ui-bouton--fantome ui-bouton--petit" type="submit">{t.quitter}</button></form>
    </div>
  </header>

  {#if data.ok}
    <p class="ui-alerte ui-alerte--succes" role="status">{t.ticketCree}</p>
  {:else if form?.code}
    <p class:ui-alerte--danger={!form.ok} class:ui-alerte--succes={form.ok} class="ui-alerte" role={form.ok ? "status" : "alert"}>{messageAction(form)}</p>
  {/if}

  <section class="ui-carte">
    <h2 class="text-lg font-semibold">{t.ouvrirTicket}</h2>
    <form method="POST" action="?/creer" class="mt-4 space-y-4">
      <div class="grid gap-4 sm:grid-cols-[1fr_180px]">
        <label class="ui-champ-groupe"><span class="ui-label">{t.sujet}</span><input class="ui-champ" name="sujet" maxlength="160" placeholder={t.sujetPlaceholder} required /></label>
        <label class="ui-champ-groupe"><span class="ui-label">{t.priorite}</span>
          <select class="ui-champ" name="priorite">
            {#each data.priorites as priorite (priorite)}<option value={priorite} selected={priorite === "normale"}>{t.priorites[priorite] ?? priorite}</option>{/each}
          </select>
        </label>
      </div>
      <label class="ui-champ-groupe"><span class="ui-label">{t.message}</span><textarea class="ui-champ" name="message" rows="5" maxlength="5000" required></textarea></label>
      <button class="ui-bouton ui-bouton--primaire" type="submit">{t.ouvrir}</button>
    </form>
  </section>

  <section class="space-y-3">
    <h2 class="text-lg font-semibold">{data.estStaff ? t.tousTickets : t.mesTickets}</h2>
    {#if data.tickets.length === 0}
      <p class="ui-carte border-dashed text-encre-douce">{t.aucunTicket}</p>
    {:else}
      <ul class="divide-y divide-bordure rounded-carte border border-bordure bg-surface">
        {#each data.tickets as ticket (ticket.id)}
          <li class="p-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <a class="font-medium underline" href={`/support/${ticket.id}`}>{ticket.sujet}</a>
              <span class="ui-etiquette">{statuts[ticket.statut] ?? ticket.statut} · {t.priorites[ticket.priorite] ?? ticket.priorite}</span>
            </div>
            <p class="mt-1 text-sm text-encre-faine">{ticket.ref} · {ticket.date}</p>
          </li>
        {/each}
      </ul>
    {/if}
  </section>

  <a class="ui-lien-action text-sm" href="/">{t.retourAccueil}</a>
</main>
