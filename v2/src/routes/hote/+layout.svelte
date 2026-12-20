
  <script lang="ts">
  import { formaterMessage as tf } from "@/lib/i18n/message";
  import type { LayoutData } from "./$types";
  import type { Snippet } from "svelte";
  import FilAriane from "@/lib/components/ui/fil-ariane.svelte";
  import RechercheGlobale from "@/lib/components/ui/recherche-globale.svelte";
  import { filArianeStaff } from "@/lib/navigation/fil-ariane";
  import {
    filtrerNavigation,
    libelleNavigation,
    lienActif,
    type CleNavigation,
    type DomaineNavigation,
  } from "@/lib/navigation/modele";
  import { NAVIGATION_STAFF } from "@/lib/navigation/navigation-staff";

  let {
    data,
    children,
  }: {
    data: LayoutData;
    children: Snippet;
  } = $props();

  const roleLibelle = $derived(data.tNav.roles);

  const libelle = (cle: CleNavigation) => libelleNavigation(data.tNav, cle);
  const actif = (href: string) => lienActif(data.chemin, href);

  const navigation = $derived(
    filtrerNavigation(NAVIGATION_STAFF, data.utilisateur.role),
  );
  const domaineActif = (domaine: DomaineNavigation) =>
    domaine.groupes.some((groupe) =>
      groupe.liens.some((lien) => actif(lien.href)),
    );
  const plusActif = $derived(navigation.domaines.some(domaineActif));
  const elementsAriane = $derived(
    filArianeStaff(data.chemin, data.tNav, "/hote", data.libelleDetail),
  );
</script>

<div class="min-h-dvh bg-fond text-encre" lang={data.langue}>
  {#if data.apercu}
    <div class="border-b border-alerte bg-alerte-douce px-5 py-2 text-sm text-alerte">
      <div class="mx-auto flex max-w-7xl flex-wrap items-center gap-3">
        <span>
          {tf(data.tNav.apercuLectureSeule, { role: data.apercu.libelle }, data.langue)}
        </span>
        <form method="POST" action="/preview/quitter">
          <button class="ui-bouton ui-bouton--secondaire ui-bouton--petit" type="submit">
            {data.tNav.quitterApercu}
          </button>
        </form>
      </div>
    </div>
  {/if}

  <header class="sticky top-0 z-30 border-b border-bordure ui-verre ui-safe-haut">
    <div class="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-5 py-3 lg:px-8">
      <a
        class="flex min-h-11 items-center gap-2.5 font-semibold tracking-tight"
        href="/hote"
      >
        {#if data.apparence.identite.logoUrl}
          <img
            class="size-8 rounded-lg object-contain"
            src={data.apparence.identite.logoUrl}
            alt=""
          />
        {:else}
          <span class="grid size-8 place-items-center rounded-lg bg-accent text-sm font-black text-sur-accent">
            {data.apparence.identite.nom.slice(0, 1)}
          </span>
        {/if}
        <span class="leading-tight">
          <span class="block text-sm font-semibold">{data.apparence.identite.nom}</span>
          <span class="block text-[0.65rem] font-medium uppercase tracking-[0.14em] text-encre-faine">
            {data.tNav.espaceHote}
          </span>
        </span>
      </a>

      <nav
        class="order-last w-full md:order-none md:w-auto md:flex-1"
        aria-label={data.tNav.navigationPrincipale}
      >
        <ul class="flex flex-wrap items-center gap-1">
          {#each navigation.principal as lien (lien.href)}
            <li>
              <a
                class="ui-nav-lien whitespace-nowrap"
                href={lien.href}
                aria-current={actif(lien.href) ? "page" : undefined}
              >
                {libelle(lien.cle)}
              </a>
            </li>
          {/each}
          <li class="shrink-0">
            <details class="ui-menu">
              <summary
                class="ui-bouton ui-bouton--petit {plusActif
                  ? 'ui-bouton--primaire'
                  : 'ui-bouton--secondaire'}"
              >
                {data.tNav.plus}
              </summary>
              <div class="ui-menu-panneau">
                {#each navigation.domaines as domaine (domaine.id)}
                  {#each domaine.groupes as groupe (groupe.id)}
                    <div class="ui-menu-groupe">
                      <p class="ui-menu-titre">{libelle(groupe.cle)}</p>
                      {#each groupe.liens as lien (lien.href)}
                        <a
                          class="ui-menu-lien"
                          href={lien.href}
                          aria-current={actif(lien.href) ? "page" : undefined}
                        >
                          {libelle(lien.cle)}
                        </a>
                      {/each}
                    </div>
                  {/each}
                {/each}
              </div>
            </details>
          </li>
        </ul>
      </nav>

      <div class="ms-auto flex min-w-0 flex-wrap items-center justify-end gap-2">
        <span class="ui-badge hidden lg:inline-flex">
          {roleLibelle[data.utilisateur.role] ?? data.utilisateur.role}
        </span>

        {#if data.superAdmin}
          <a class="ui-bouton ui-bouton--fantome ui-bouton--petit" href="/supervision">
            {data.tNav.supervision}
          </a>
          <a class="ui-bouton ui-bouton--fantome ui-bouton--petit" href="/supervision/apparence">
            {data.tNav.apparence}
          </a>
        {/if}

        <details class="ui-menu">
          <summary class="ui-bouton ui-bouton--secondaire ui-bouton--petit">
            {roleLibelle[data.utilisateur.role] ?? data.utilisateur.role}
          </summary>
          <div class="ui-menu-panneau">
            <div class="ui-menu-groupe">
              <p class="ui-menu-titre">{data.utilisateur.email}</p>
              <form method="GET" action="/api/langue" class="flex items-center gap-2 px-2 py-1">
                <label class="ui-label text-xs" for="hote-langue">{data.tNav.langue}</label>
                <select class="ui-champ uppercase" id="hote-langue" name="lang">
                  {#each data.languesStaff as option (option.code)}
                    <option value={option.code} selected={option.code === data.langue}>{option.nom}{option.couverture < 100 ? ` · ${option.couverture} %` : ""}</option>
                  {/each}
                </select>
                <button class="ui-bouton ui-bouton--secondaire ui-bouton--petit" type="submit">
                  OK
                </button>
              </form>
              <a class="ui-menu-lien" href="/hote/preferences">{data.tNav.preferences}</a>
              <a class="ui-menu-lien" href="/">{data.tNav.voirSite}</a>
              <form method="POST" action="/logout">
                <button class="ui-menu-lien w-full text-start" type="submit">
                  {data.tNav.quitter}
                </button>
              </form>
            </div>
          </div>
        </details>
      </div>
    </div>
  </header>

  <div class="mx-auto max-w-7xl px-5 pt-4 lg:px-8">
    <div class="flex flex-wrap items-center gap-4">
      {#if elementsAriane.length > 1}
        <FilAriane elements={elementsAriane} />
      {/if}
      <div class="ms-auto w-full sm:w-80">
        <RechercheGlobale
          libelle={data.tNav.recherche}
          libelleBouton={data.tNav.recherche}
        />
      </div>
    </div>
  </div>

  {@render children()}
</div>
