<script lang="ts">
  import Alerte from "@/lib/components/ui/alerte.svelte";
  import BarreActionMobile from "@/lib/components/ui/barre-action-mobile.svelte";
  import ChampErreur from "@/lib/components/ui/champ-erreur.svelte";
  import EtatChargement from "@/lib/components/ui/etat-chargement.svelte";
  import FilAriane from "@/lib/components/ui/fil-ariane.svelte";
  import IndicateurEtapes from "@/lib/components/ui/indicateur-etapes.svelte";
  import RechercheGlobale from "@/lib/components/ui/recherche-globale.svelte";
  import ResumePrix from "@/lib/components/ui/resume-prix.svelte";
  import SelecteurLangue from "@/lib/components/ui/selecteur-langue.svelte";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
  const t = $derived(data.t);
</script>

<svelte:head>
  <title>{t.titreMeta}</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-5xl space-y-10 px-6 py-12">
  <header class="ui-entete space-y-2">
    <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">
      {t.surtitre}
    </p>
    <h1 class="text-3xl font-semibold tracking-tight">{t.titre}</h1>
    <p class="text-encre-douce">
      {t.intro}
    </p>
  </header>

  <section class="ui-carte space-y-4">
    <h2 class="text-xl font-semibold">{t.boutonsTitre}</h2>
    <div class="flex flex-wrap gap-3">
      <button class="ui-bouton ui-bouton--primaire" type="button">{t.boutonPrimaire}</button>
      <button class="ui-bouton ui-bouton--secondaire" type="button">{t.boutonSecondaire}</button>
      <button class="ui-bouton ui-bouton--encre" type="button">{t.boutonEncre}</button>
      <button class="ui-bouton ui-bouton--fantome" type="button">{t.boutonFantome}</button>
      <button class="ui-bouton ui-bouton--danger" type="button">{t.boutonDanger}</button>
      <button class="ui-bouton ui-bouton--primaire ui-bouton--petit" type="button">{t.boutonPetit}</button>
    </div>
  </section>

  <section class="grid gap-4 md:grid-cols-3">
    {#each [[t.carteTitre, t.carteTexte], [t.kpiTitre, t.kpiTexte], [t.badgeTitre, t.badgeTexte]] as [titre, texte]}
      <article class="ui-carte space-y-2">
        <span class="ui-badge ui-badge--accent">{t.badgeExemple}</span>
        <h3 class="font-semibold">{titre}</h3>
        <p class="text-sm text-encre-douce">{texte}</p>
      </article>
    {/each}
  </section>

  <section class="ui-carte space-y-4">
    <h2 class="text-xl font-semibold">{t.champsTitre}</h2>
    <div class="grid gap-4 md:grid-cols-2">
      <label class="space-y-2">
        <span class="ui-label">{t.champNom}</span>
        <input class="ui-champ" placeholder={t.champNomPlaceholder} />
      </label>
      <label class="space-y-2">
        <span class="ui-label">{t.champArrivee}</span>
        <input class="ui-champ" type="date" />
      </label>
      <label class="space-y-2 md:col-span-2">
        <span class="ui-label">{t.champMessage}</span>
        <textarea class="ui-champ" rows="3" placeholder={t.champMessagePlaceholder}></textarea>
      </label>
    </div>
  </section>

  <section class="ui-carte space-y-3">
    <h2 class="text-xl font-semibold">{t.alertesTitre}</h2>
    <p role="status" class="ui-alerte">{t.alerteInfo}</p>
    <p class="ui-alerte ui-alerte--ok" role="status">{t.alerteOk}</p>
    <p role="status" class="ui-alerte ui-alerte--alerte">{t.alerteAttention}</p>
    <p class="ui-alerte ui-alerte--danger" role="alert">{t.alerteDanger}</p>
  </section>

  <section class="ui-carte space-y-4">
    <h2 class="text-xl font-semibold">{t.tableauTitre}</h2>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div
      class="w-full min-w-0 overflow-x-auto"
      role="region"
      tabindex="0" aria-label={t.tableauDemoAria}
    >
      <table class="ui-tableau">
        <caption class="sr-only">{t.tableauDemoCaption}</caption>
        <thead>
          <tr><th>{t.colLogement}</th><th>{t.colVille}</th><th>{t.colStatut}</th></tr>
        </thead>
        <tbody>
          <tr><td>Santa Severa</td><td>Saint-Laurent-du-Var</td><td><span class="ui-badge ui-badge--ok">{t.statutActif}</span></td></tr>
          <tr><td>Villa des Pins</td><td>Antibes</td><td><span class="ui-badge ui-badge--alerte">{t.statutAVerifier}</span></td></tr>
        </tbody>
      </table>
    </div>
  </section>

  <nav class="ui-nav" aria-label={t.navDemoAria}>
    <a class="ui-nav-lien" href="/design" aria-current="page">{t.navActif}</a>
    <a class="ui-nav-lien" href="/design">{t.navSecond}</a>
    <a class="ui-nav-lien" href="/design">{t.navTroisieme}</a>
  </nav>

  <section class="ui-carte space-y-4">
    <h2 class="text-xl font-semibold">{t.typoTitre}</h2>
    <p class="ui-titre-1">{t.typoNiveau1}</p>
    <p class="ui-titre-2">{t.typoNiveau2}</p>
    <p class="ui-titre-3">{t.typoNiveau3}</p>
    <p class="ui-lecture text-encre-douce">
      {t.typoTexte}
    </p>
  </section>

  <section class="ui-carte space-y-4">
    <h2 class="text-xl font-semibold">{t.ciblesTitre}</h2>
    <p class="text-sm text-encre-douce">
      {t.ciblesTexteAvant}
      <code>var(--hauteur-controle)</code>
      {t.ciblesTexteApres}
    </p>
    <div class="flex flex-wrap items-center gap-3">
      <button class="ui-bouton ui-bouton--primaire" type="button">{t.boutonDemo}</button>
      <button class="ui-bouton ui-bouton--secondaire ui-bouton--petit" type="button">
        {t.boutonPetitDemo}
      </button>
      <a class="ui-cible ui-bouton ui-bouton--fantome" href="/design">{t.lienCible}</a>
    </div>
  </section>

  <section class="ui-carte space-y-4">
    <h2 class="text-xl font-semibold">
      {t.themeTitre}
    </h2>
    <p class="text-sm text-encre-douce">
      {t.themeIntro}
    </p>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div
      class="w-full min-w-0 overflow-x-auto"
      role="region"
      tabindex="0" aria-label={t.themeSeuilsAria}
    >
      <table class="ui-tableau w-full">
        <caption class="sr-only">{t.themeSeuilsCaption}</caption>
        <thead>
          <tr>
            <th scope="col">{t.colControle}</th>
            <th scope="col">{t.colSeuil}</th>
            <th scope="col">{t.colVerifiePar}</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>{t.seuilContraste}</td>
            <td>{t.seuilContrasteValeur}</td>
            <td><code>src/lib/theme/validation.ts</code></td>
          </tr>
          <tr>
            <td>{t.seuilCible}</td>
            <td>{t.seuilCibleValeur}</td>
            <td><code>densite.hauteurControle</code></td>
          </tr>
          <tr>
            <td>{t.seuilDebordement}</td>
            <td>{t.seuilDebordementValeur}</td>
            <td><code>scripts/mesurer-cibles.mjs</code></td>
          </tr>
          <tr>
            <td>{t.seuilAxe}</td>
            <td>{t.seuilAxeValeur}</td>
            <td><code>scripts/audit-a11y.mjs</code></td>
          </tr>
        </tbody>
      </table>
    </div>
    <ol class="list-decimal space-y-2 ps-6 text-sm text-encre-douce">
      <li>
        <strong>{t.procedure1Titre}</strong> —
        {t.procedure1Texte}
      </li>
      <li>
        <strong>{t.procedure2Titre}</strong> —
        <a class="ui-lien-action" href="/supervision/apparence/apercu-composants"
          >{t.procedure2Lien}</a
        >
        {t.procedure2Texte}
      </li>
      <li>
        <strong>{t.procedure3Titre}</strong> —
        {t.procedure3Texte}
      </li>
      <li>
        <strong>{t.procedure4Titre}</strong> —
        {t.procedure4Texte}
      </li>
      <li>
        <strong>{t.procedure5Titre}</strong> —
        {t.procedure5Texte}
      </li>
    </ol>
    <p class="text-sm text-encre-faine">
      {t.commandeTexte}
    </p>
  </section>

  <section class="ui-carte space-y-4">
    <h2 class="text-xl font-semibold">{t.arianeTitre}</h2>
    <FilAriane
      elements={[
        { libelle: t.arianeTableauBord, href: "/hote" },
        { libelle: t.arianeLogements, href: "/hote/logements" },
        { libelle: "Santa Severa" },
      ]}
    />
    <p class="text-sm text-encre-douce">
      {t.arianeTexte}
    </p>
  </section>

  <section class="ui-carte space-y-4">
    <h2 class="text-xl font-semibold">{t.etapesTitre}</h2>
    <IndicateurEtapes
      active="dates"
      libelle={data.tComposants.etapesNom}
      enCours={data.tComposants.etapeEnCours}
      etapes={[
        { id: "dates", libelle: t.etapeDates },
        { id: "logement", libelle: t.etapeLogement },
        { id: "coordonnees", libelle: t.etapeCoordonnees },
        { id: "envoi", libelle: t.etapeEnvoi },
      ]}
    />
    <p class="text-sm text-encre-douce">
      {t.etapesTexte}
    </p>
  </section>

  <section class="ui-carte space-y-4">
    <h2 class="text-xl font-semibold">{t.prixTitre}</h2>
    <ResumePrix
      nuits={7}
      voyageurs={2}
      prixNuitCentimes={12000}
      totalCentimes={84000}
      taxeCentimes={1200}
      devise="EUR"
      langue={data.langue}
      libelles={data.tComposants}
      inclusions={[t.prixInclusionMenage, t.prixInclusionDraps]}
    />
    <p class="text-sm text-encre-douce">
      {t.prixTexte}
    </p>
  </section>

  <section class="ui-carte space-y-4">
    <h2 class="text-xl font-semibold">{t.langueTitre}</h2>
    <SelecteurLangue langue={data.langue} libelle={data.tCommun.choisirLangue} />
    <p class="text-sm text-encre-douce">
      {t.langueTexte}
    </p>
  </section>

  <section class="ui-carte space-y-4">
    <h2 class="text-xl font-semibold">{t.pucesTitre}</h2>
    <div class="flex flex-wrap gap-3">
      <span class="ui-puce-active" aria-current="true">{t.puceActive}</span>
      <span class="ui-puce">{t.puceInactive}</span>
      <span class="ui-puce">{t.puceInactive}</span>
    </div>
    <p class="text-sm text-encre-douce">
      {t.pucesTexte}
    </p>
  </section>

  <section class="ui-carte space-y-4">
    <h2 class="text-xl font-semibold">{t.barreTitre}</h2>
    <BarreActionMobile
      appelerHref="tel:+33600000000"
      appelerLibelle={t.barreAppeler}
      ecrireHref="mailto:contact@lcd.test"
      ecrireLibelle={t.barreEcrire}
      guideHref="/aide"
      guideLibelle={t.barreGuide}
      libelle={data.tComposants.actions}
    />
    <p class="text-sm text-encre-douce">
      {t.barreTexte}
    </p>
  </section>

  <section class="ui-carte space-y-4">
    <h2 class="text-xl font-semibold">{t.rechercheTitre}</h2>
    <RechercheGlobale libelle={t.rechercheLibelle} />
    <p class="text-sm text-encre-douce">
      {t.rechercheTexte}
    </p>
  </section>

  <section class="ui-carte space-y-4">
    <h2 class="text-xl font-semibold">{t.erreursTitre}</h2>
    <div class="grid gap-4 md:grid-cols-2">
      <div class="space-y-2">
        <label class="ui-label" for="design-email">{t.champCourriel}</label>
        <input
          class="ui-champ"
          id="design-email"
          aria-describedby="design-email-erreur"
          aria-invalid="true"
          value="adresse-incomplete"
        />
        <ChampErreur
          id="design-email-erreur"
          message={t.champCourrielErreur}
        />
      </div>
      <div class="space-y-2">
        <p class="ui-label">{t.chargementLibelle}</p>
        <EtatChargement libelle={t.chargementTexte} lignes={3} />
      </div>
    </div>
  </section>

  <section class="ui-carte space-y-4">
    <h2 class="text-xl font-semibold">{t.alertesComposantTitre}</h2>
    <Alerte ton="info">{t.alerteInfo}</Alerte>
    <Alerte ton="ok">{t.alerteOk}</Alerte>
    <Alerte ton="attention">{t.alerteAttention}</Alerte>
    <Alerte ton="danger">{t.alerteDangerAnnonce}</Alerte>
  </section>
</main>
