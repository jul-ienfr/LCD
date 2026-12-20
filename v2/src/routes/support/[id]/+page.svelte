<script lang="ts">
  import { formaterMessage as tf } from "@/lib/i18n/message";
  import type { ActionData, PageData } from "./$types";

  let { data, form }: { data: PageData; form: ActionData } = $props();

  const statuts = $derived(data.statuts);
  const t = $derived(data.t);
  const langue = $derived(data.langue);

  const libellesTransition = $derived(t.transitions as unknown as Record<string, string>);

  function messageAction(valeur: ActionData): string {
    if (!valeur) return "";
    if (valeur.code === "okStatut") {
      return tf(t.okStatut, { statut: statuts[valeur.statut] ?? valeur.statut }, langue);
    }
    if (valeur.code === "okReponse") return t.okReponse;
    if (valeur.code && valeur.code !== "metier") {
      return (t as unknown as Record<string, string>)[valeur.code] ?? valeur.message ?? "";
    }
    return valeur.message ?? "";
  }
</script>

<svelte:head>
  <title>{tf(t.metaTicket, { sujet: data.ticket.sujet }, langue)}</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-3xl space-y-8 px-6 py-12">
  <header class="flex flex-wrap items-end justify-between gap-4">
    <div class="space-y-2">
      <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">{tf(t.surtitreTicket, { ref: data.ticket.ref }, langue)}</p>
      <h1 class="text-3xl font-semibold tracking-tight">{data.ticket.sujet}</h1>
      <p class="text-encre-douce">{tf(t.ligneMeta, { statut: statuts[data.ticket.statut] ?? data.ticket.statut, priorite: t.priorites[data.ticket.priorite] ?? data.ticket.priorite, date: data.ticket.date }, langue)}</p>
    </div>
    <a class="ui-lien-action text-sm" href="/support">{t.retourSupport}</a>
  </header>

  {#if form?.code}
    <p class:ui-alerte--danger={!form.ok} class:ui-alerte--succes={form.ok} class="ui-alerte" role={form.ok ? "status" : "alert"}>{messageAction(form)}</p>
  {/if}

  {#if data.estStaff && data.transitions.length > 0}
    <div class="flex flex-wrap gap-2">
      {#each data.transitions as statut (statut)}
        <form method="POST" action="?/statut">
          <input type="hidden" name="ticketId" value={data.ticket.id} />
          <input type="hidden" name="statut" value={statut} />
          <button class="ui-bouton ui-bouton--secondaire ui-bouton--petit" type="submit">{libellesTransition[statut] ?? statut}</button>
        </form>
      {/each}
    </div>
  {/if}

  <section class="space-y-3">
    {#each data.messages as message (message.id)}
      <article class="ui-carte">
        <header class="flex flex-wrap items-center justify-between gap-2 text-sm">
          <p class="font-medium">{message.auteur}</p>
          <p class="text-encre-faine">{message.date}</p>
        </header>
        <p class="mt-2 whitespace-pre-line text-encre-douce">{message.contenu}</p>
      </article>
    {/each}
  </section>

  <section class="ui-carte">
    <h2 class="text-lg font-semibold">{t.repondre}</h2>
    <form method="POST" action="?/repondre" class="mt-4 space-y-3">
      <input type="hidden" name="ticketId" value={data.ticket.id} />
      <label class="ui-champ-groupe"><span class="ui-label">{t.message}</span><textarea class="ui-champ" name="message" rows="5" maxlength="5000" required></textarea></label>
      <button class="ui-bouton ui-bouton--primaire" type="submit">{t.envoyerReponse}</button>
    </form>
  </section>
</main>
