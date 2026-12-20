<script lang="ts">
  import { formaterMessage as tf } from "@/lib/i18n/message";
  import type { ActionData, PageData } from "./$types";

  let { data, form }: { data: PageData; form: ActionData } = $props();

  const t = $derived(data.t);
  const langue = $derived(data.langue);
  const sources = $derived<Record<string, string>>({
    site: t.sourceSite,
    manuel: t.sourceManuel,
    recommandation: t.sourceRecommandation,
    salon: t.sourceSalon,
  });

  function messageAction(valeur: { ok?: boolean; code?: string; message?: string; nom?: string } | null): string {
    if (!valeur) return "";
    if (valeur.code === "okCree") return tf(t.okCree, { nom: valeur.nom ?? "" }, langue);
    if (valeur.code && valeur.code !== "metier") {
      return (t as unknown as Record<string, string>)[valeur.code] ?? valeur.message ?? "";
    }
    return valeur.message ?? "";
  }
</script>

<svelte:head>
  <title>{t.titrePage}</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-6xl space-y-8 px-6 py-12">
  <header class="flex flex-wrap items-end justify-between gap-4">
    <div class="space-y-2">
      <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">{t.surtitre}</p>
      <h1 class="text-3xl font-semibold tracking-tight">{t.titre}</h1>
      <p class="text-encre-douce">{tf(t.resume, { prospects: data.nombreProspects, enCours: data.enCours, gagnes: data.gagnes, offres: data.nombreOffres }, langue)}</p>
    </div>
    <div class="flex flex-wrap items-center gap-3">
      <a class="ui-lien-action text-sm" href="/hote/securite">{t.securite}</a>
      <a class="ui-lien-action text-sm" href="/support">{t.support}</a>
      <form method="POST" action="/logout"><button class="ui-bouton ui-bouton--fantome ui-bouton--petit" type="submit">{t.quitter}</button></form>
    </div>
  </header>

  {#if form?.code}
    <p class:ui-alerte--danger={!form.ok} class:ui-alerte--succes={form.ok} class="ui-alerte" role={form.ok ? "status" : "alert"}>{messageAction(form)}</p>
  {/if}

  <section class="ui-carte">
    <h2 class="text-lg font-semibold">{t.nouveauProspect}</h2>
    <form method="POST" action="?/creer" class="mt-4 grid gap-3 sm:grid-cols-2">
      <label class="ui-champ-groupe"><span class="ui-label">{t.nom}</span><input class="ui-champ" name="nom" required /></label>
      <label class="ui-champ-groupe"><span class="ui-label">{t.source}</span>
        <select class="ui-champ" name="source">
          <option value="site">{t.sourceSite}</option>
          <option value="manuel">{t.sourceManuel}</option>
          <option value="recommandation">{t.sourceRecommandation}</option>
          <option value="salon">{t.sourceSalon}</option>
        </select>
      </label>
      <label class="ui-champ-groupe"><span class="ui-label">{t.email}</span><input class="ui-champ" type="email" name="email" /></label>
      <label class="ui-champ-groupe"><span class="ui-label">{t.telephone}</span><input class="ui-champ" type="tel" name="telephone" /></label>
      <label class="ui-champ-groupe sm:col-span-2"><span class="ui-label">{t.notes}</span><textarea class="ui-champ" name="notes" rows="2"></textarea></label>
      <div class="sm:col-span-2"><button class="ui-bouton ui-bouton--primaire" type="submit">{t.creerProspect}</button></div>
    </form>
  </section>

  <section class="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
    {#each data.prospection as colonne (colonne.statut)}
      <div class="rounded-carte border border-bordure bg-surface p-4">
        <h2 class="flex items-center justify-between text-sm font-semibold uppercase tracking-wide text-encre-douce">
          <span>{colonne.libelle}</span>
          <span class="ui-etiquette">{colonne.items.length}</span>
        </h2>
        <ul class="mt-3 space-y-2">
          {#each colonne.items as prospect (prospect.id)}
            <li>
              <a class="block rounded-controle border border-bordure p-3 hover:bg-surface-2" href={`/commercial/prospects/${prospect.id}`}>
                <p class="font-medium">{prospect.nom}</p>
                <p class="text-xs text-encre-faine">{sources[prospect.source] ?? prospect.source}{prospect.email ? ` · ${prospect.email}` : ""}</p>
              </a>
            </li>
          {/each}
          {#if colonne.items.length === 0}<li class="text-xs text-encre-faine">{t.aucunProspect}</li>{/if}
        </ul>
      </div>
    {/each}
  </section>

  <a class="ui-lien-action text-sm" href="/">{t.retourAccueil}</a>
</main>
