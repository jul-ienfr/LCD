<script lang="ts">
  import { formaterMessage as tf } from "@/lib/i18n/message";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
  const tNav = $derived(data.tNav);
  const t = $derived(data.t);

  const CLES_THEME: Record<string, string> = {
    sejour: "themeSejour",
    ocean: "themeOcean",
    sable: "themeSable",
    nuit: "themeNuit",
    foret: "themeForet",
    ardoise: "themeArdoise",
  };
  const nomTheme = (id: string): string => {
    const cle = CLES_THEME[id];
    return cle ? t[cle as keyof typeof t] : id;
  };

  const themes = $derived(
    ["sejour", "ocean", "sable", "nuit", "foret", "ardoise"].map((id) => ({
      id,
      nom: nomTheme(id),
    })),
  );

  const mode = $derived(data.mode);
  const themeAffiche = $derived(data.themeAffiche);

  /** Aperçu d'un autre thème que le thème actif : on force ses jetons. */
  const styleApercu = $derived.by(() => {
    if (!themeAffiche) return undefined;
    const palette = mode === "sombre" ? themeAffiche.sombre : themeAffiche.clair;
    return [
      `--fond:${palette.fond}`,
      `--surface:${palette.surface}`,
      `--surface-2:${palette.surface2}`,
      `--bordure:${palette.bordure}`,
      `--encre:${palette.encre}`,
      `--encre-douce:${palette.encreDouce}`,
      `--encre-faine:${palette.encreFaine}`,
      `--accent:${palette.accent}`,
      `--accent-fonce:${palette.accentFonce}`,
      `--accent-douce:${palette.accentDouce}`,
    ].join(";");
  });
</script>

<svelte:head>
  <title>{t.titreMeta}</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<main id="contenu" class="mx-auto max-w-5xl space-y-8 px-6 py-10">
  <header class="ui-entete space-y-3">
    <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">
      {t.surtitre}
    </p>
    <h1 class="text-3xl font-semibold tracking-tight">{t.titre}</h1>
    <p class="max-w-2xl text-encre-douce">
      {t.intro}
    </p>
    <p>
      <a class="ui-lien-action" href="/supervision/apparence">{t.retourApparence}</a>
    </p>
  </header>

  <nav class="ui-carte flex flex-wrap items-center gap-3" aria-label={t.choixApercu}>
    <span class="ui-label">{t.mode}</span>
    <a
      class="ui-bouton {mode === "clair" ? "ui-bouton--encre" : "ui-bouton--secondaire"}"
      href="?mode=clair"
      aria-current={mode === "clair" ? "page" : undefined}>{t.clair}</a
    >
    <a
      class="ui-bouton {mode === "sombre" ? "ui-bouton--encre" : "ui-bouton--secondaire"}"
      href="?mode=sombre"
      aria-current={mode === "sombre" ? "page" : undefined}>{t.sombre}</a
    >
    <span class="ui-label ms-4">{t.theme}</span>
    <a
      class="ui-bouton {themeAffiche ? 'ui-bouton--secondaire' : 'ui-bouton--encre'}"
      href="?mode={mode}"
      aria-current={themeAffiche ? undefined : "page"}>{t.actif}</a
    >
    {#each themes as theme (theme.id)}
      <a
        class="ui-bouton {(themeAffiche?.id ?? '') === theme.id
          ? 'ui-bouton--encre'
          : 'ui-bouton--secondaire'}"
        href="?mode={mode}&themeId={theme.id}"
        aria-current={(themeAffiche?.id ?? "") === theme.id ? "page" : undefined}
        >{theme.nom}</a
      >
    {/each}
  </nav>

  <p class="ui-alerte ui-alerte--attention" role="status">
    {t.mode} <strong>{mode}</strong>
    {#if themeAffiche}
      · {tf(t.themeForce, { theme: nomTheme(themeAffiche.id) })}
    {:else}
      · {t.themeActifSite}
    {/if}
    . {t.jetonsLocaux}
  </p>

  <div class="space-y-8" style={styleApercu}>
    <section class="ui-carte space-y-4">
      <h2 class="text-xl font-semibold">{t.boutonsTitre}</h2>
      <div class="flex flex-wrap gap-3">
        <button class="ui-bouton ui-bouton--primaire" type="button">{t.primaire}</button>
        <button class="ui-bouton ui-bouton--secondaire" type="button">{t.secondaire}</button>
        <button class="ui-bouton ui-bouton--encre" type="button">{t.encre}</button>
        <button class="ui-bouton ui-bouton--fantome" type="button">{t.fantome}</button>
        <button class="ui-bouton ui-bouton--danger" type="button">{t.danger}</button>
        <button class="ui-bouton ui-bouton--large ui-bouton--primaire" type="button">
          {t.large}
        </button>
        <button class="ui-bouton ui-bouton--primaire" type="button" disabled>
          {t.desactive}
        </button>
      </div>
      <p class="text-sm text-encre-douce">
        {t.boutonsAide}
      </p>
    </section>

    <section class="ui-carte space-y-4">
      <h2 class="text-xl font-semibold">{t.champsTitre}</h2>
      <div class="grid gap-4 md:grid-cols-2">
        <label class="space-y-2">
          <span class="ui-label">{t.arrivee}</span>
          <input class="ui-champ" type="date" name="arrivee" />
        </label>
        <label class="space-y-2">
          <span class="ui-label">{t.voyageurs}</span>
          <select class="ui-champ" name="voyageurs">
            <option value="1">{t.voyageur1}</option>
            <option value="2">{t.voyageur2}</option>
            <option value="4">{t.voyageur4}</option>
          </select>
        </label>
        <label class="space-y-2 md:col-span-2">
          <span class="ui-label">{t.message}</span>
          <textarea class="ui-champ" name="message" rows="3" placeholder={t.messagePlaceholder}
          ></textarea>
        </label>
        <label class="flex min-h-11 min-w-11 items-center gap-3 text-sm md:col-span-2">
          <input type="checkbox" name="consentement" />
          <span>{t.consentement}</span>
        </label>
      </div>
      <div class="flex flex-wrap gap-3">
        <button class="ui-bouton ui-bouton--primaire" type="button">{t.envoyer}</button>
        <button class="ui-bouton ui-bouton--secondaire" type="button">{t.annuler}</button>
      </div>
      <p class="text-sm text-encre-douce">
        {t.champsAide}
      </p>
    </section>

    <section class="ui-carte space-y-4">
      <h2 class="text-xl font-semibold">{t.alertesTitre}</h2>
      <p class="ui-alerte ui-alerte--ok" role="status">{t.alerteSucces}</p>
      <p class="ui-alerte ui-alerte--attention" role="status">
        {t.alerteAttention}
      </p>
      <p class="ui-alerte ui-alerte--danger" role="alert">
        {t.alerteErreur}
      </p>
      <p class="text-sm text-encre-faine">{t.etatVide}</p>
      <p class="text-sm text-encre-faine">{t.chargement}</p>
    </section>

    <section class="ui-carte space-y-4">
      <h2 class="text-xl font-semibold">{t.badgesTitre}</h2>
      <div class="flex flex-wrap gap-3">
        <span class="ui-badge ui-badge--accent">{t.badgeAccent}</span>
        <span class="ui-badge ui-badge--ok">{t.badgeConfirme}</span>
        <span class="ui-badge ui-badge--alerte">{t.badgeEnAttente}</span>
        <span class="ui-badge ui-badge--danger">{t.badgeAnnule}</span>
      </div>
      <p class="text-sm text-encre-douce">
        {t.badgesAide}
      </p>
    </section>

    <section class="ui-carte space-y-4">
      <h2 class="text-xl font-semibold">{t.tableauTitre}</h2>
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <div role="region" tabindex="0" aria-label={tNav.tableauDefilant}  class="overflow-x-auto">
        <table class="ui-tableau w-full">
          <caption class="sr-only">{t.tableauCaption}</caption>
          <thead>
            <tr>
              <th scope="col">{t.colLogement}</th>
              <th scope="col">{t.colArrivee}</th>
              <th scope="col">{t.colStatut}</th>
              <th scope="col">{t.colMontant}</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Studio Vieux-Port</td>
              <td>2026-12-04</td>
              <td><span class="ui-badge ui-badge--ok">{t.badgeConfirme}</span></td>
              <td>412 €</td>
            </tr>
            <tr>
              <td>Loft Bellecour</td>
              <td>2026-12-11</td>
              <td><span class="ui-badge ui-badge--alerte">{t.badgeEnAttente}</span></td>
              <td>688 €</td>
            </tr>
            <tr>
              <td>Maison Calanques</td>
              <td>2026-12-20</td>
              <td><span class="ui-badge ui-badge--danger">{t.badgeAnnule}</span></td>
              <td>1 240 €</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="text-sm text-encre-douce">
        {t.tableauAide}
      </p>
    </section>

    <section class="ui-carte space-y-3">
      <h2 class="text-xl font-semibold">{t.liensTitre}</h2>
      <p class="text-encre-douce">
        {t.liensAvant} <a class="ui-lien" href="/design">{t.liensLien}</a>
        {t.liensApres}
      </p>
      <p>
        <a class="ui-bouton ui-bouton--secondaire" href="/design">
          {t.lienBouton}
        </a>
      </p>
    </section>
  </div>
</main>
