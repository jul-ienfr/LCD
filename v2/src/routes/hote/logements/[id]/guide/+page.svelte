<script lang="ts">
  import type { ActionData, PageData } from "./$types";
  import ConfirmationAction from "@/lib/components/ui/confirmation-action.svelte";

  let { data, form }: { data: PageData; form: ActionData } = $props();
  const t = $derived(data.t);
  const categorieLibelle = (code: string) =>
    data.categoriesLieu.find((categorie) => categorie.code === code)?.libelle ?? code;
</script>

<svelte:head>
  <title>{t.titrePage.replace("{nom}", data.logement.nom)}</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-3xl space-y-8 px-6 py-12">
  <header class="flex flex-wrap items-end justify-between gap-4">
    <div class="space-y-2">
      <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">
        {t.surtitre.replace("{code}", data.logement.code)}
      </p>
      <h1 class="text-3xl font-semibold tracking-tight">
        {t.titre.replace("{nom}", data.logement.nom)}
      </h1>
      <p class="text-encre-douce">
        {t.description}
      </p>
    </div>
    <a class="ui-lien-action text-sm" href="/hote/logements/{data.logement.id}">{t.retour}</a>
  </header>

  <section class="ui-carte space-y-3">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="text-lg font-semibold">{t.qrTitre}</h2>
        <p class="text-sm text-encre-douce">
          {t.qrAide}
        </p>
      </div>
      <a
        class="ui-bouton ui-bouton--secondaire ui-bouton--petit"
        download
        href="/hote/logements/{data.logement.id}/guide/pdf?langue={data.langueActive}"
      >
        {t.telechargerPdf}
      </a>
    </div>
    {#if data.qrDataUrl && data.guideUrl}
      <div class="flex flex-wrap items-center gap-6">
        <img
          src={data.qrDataUrl}
          width="240"
          height="240"
          alt={t.qrAlt}
          class="rounded-xl border border-bordure bg-white p-2"
        />
        <div class="space-y-3">
          <form method="GET" class="flex flex-wrap items-end gap-2">
            <input type="hidden" name="langue" value={data.langueActive} />
            <label class="space-y-1 text-sm">
              <span class="ui-label">{t.sejour}</span>
              <select class="ui-champ" name="reservation">
                {#each data.sejours as sejour (sejour.id)}
                  <option value={sejour.id} selected={sejour.id === data.reservationQr}>
                    {sejour.ref} · {sejour.debut} → {sejour.fin}
                  </option>
                {/each}
              </select>
            </label>
            <button class="ui-bouton ui-bouton--secondaire ui-bouton--petit" type="submit">
              {t.afficherQr}
            </button>
          </form>
          <a class="text-sm underline" href={data.guideUrl} target="_blank" rel="noreferrer">
            {t.ouvrirLien}
          </a>
        </div>
      </div>
    {:else}
      <p class="text-sm text-encre-douce">
        {t.aucunSejour}
      </p>
    {/if}
  </section>

  <section class="ui-carte space-y-4">
    <div>
      <h2 class="text-lg font-semibold">{t.adressesTitre}</h2>
      <p class="text-sm text-encre-douce">
        {t.adressesAide}
      </p>
    </div>
    {#if data.lieux.length > 0}
      <ul class="divide-y divide-bordure text-sm">
        {#each data.lieux as lieu (lieu.id)}
          <li class="flex flex-wrap items-center justify-between gap-2 py-2">
            <div>
              <p class="font-medium">
                {lieu.nom}
                <span class="text-xs font-normal text-encre-faine">· {categorieLibelle(lieu.categorie)}</span>
                {#if !lieu.visibleGuide}
                  <span class="ui-badge ui-badge--alerte ms-2">{t.masque}</span>
                {/if}
              </p>
              {#if lieu.adresse}<p class="text-xs text-encre-faine">{lieu.adresse}</p>{/if}
            </div>
            <div class="flex items-center gap-2">
              <form method="POST" action="?/lieuVisibilite">
                <input type="hidden" name="logementId" value={data.logement.id} />
                <input type="hidden" name="lieuId" value={lieu.id} />
                <button class="ui-bouton ui-bouton--secondaire ui-bouton--petit" type="submit">
                  {lieu.visibleGuide ? t.masquer : t.afficher}
                </button>
              </form>
              <ConfirmationAction
                langue={data.langue}
                action="supprimerLieu"
                cible={lieu.id}
                libelle={t.supprimer}
                champs={{
                  logementId: data.logement.id,
                  lieuId: lieu.id,
                }}
              />
            </div>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="text-sm text-encre-douce">{t.aucuneAdresse}</p>
    {/if}

    <form method="POST" action="?/lieu" class="grid gap-3 border-t border-bordure pt-4 sm:grid-cols-2">
      <input type="hidden" name="logementId" value={data.logement.id} />
      <label class="space-y-2">
        <span class="ui-label">{t.nomLieu}</span>
        <input class="ui-champ" name="nom" maxlength="120" required placeholder={t.nomLieuPlaceholder} />
      </label>
      <label class="space-y-2">
        <span class="ui-label">{t.categorie}</span>
        <select class="ui-champ" name="categorie">
          {#each data.categoriesLieu as categorie (categorie.code)}
            <option value={categorie.code}>{categorie.libelle}</option>
          {/each}
        </select>
      </label>
      <label class="space-y-2">
        <span class="ui-label">{t.adresse}</span>
        <input class="ui-champ" name="adresse" maxlength="300" />
      </label>
      <label class="space-y-2">
        <span class="ui-label">{t.lien}</span>
        <input class="ui-champ" name="url" type="url" placeholder="https://…" />
      </label>
      <label class="space-y-2 sm:col-span-2">
        <span class="ui-label">{t.descriptionChamp}</span>
        <textarea class="ui-champ" name="description" rows="2" maxlength="500"></textarea>
      </label>
      <label class="space-y-2">
        <span class="ui-label">{t.ordre}</span>
        <input class="ui-champ w-24" name="ordre" type="number" min="0" max="1000" step="1" value="0" />
      </label>
      <div class="flex items-end">
        <button class="ui-bouton ui-bouton--secondaire" type="submit">{t.ajouter}</button>
      </div>
    </form>
  </section>

  <!-- Sélecteur de langue -->
  <nav class="flex flex-wrap gap-2" aria-label={t.langues}>
    {#each data.langues as langue (langue.code)}
      <a
        class="ui-bouton ui-bouton--petit {langue.code === data.langueActive ? 'ui-bouton--primaire' : 'ui-bouton--secondaire'}"
        href="/hote/logements/{data.logement.id}/guide?langue={langue.code}"
        aria-current={langue.code === data.langueActive ? "page" : undefined}
      >
        {langue.libelle}{langue.aContenu ? " ●" : ""}
      </a>
    {/each}
  </nav>

  <!-- Langue par défaut -->
  <section class="ui-carte">
    <form method="POST" action="?/langueDefaut" class="flex flex-wrap items-center gap-3">
      <input type="hidden" name="logementId" value={data.logement.id} />
      <label class="ui-label" for="langueDefaut">{t.langueDefaut}</label>
      <select class="ui-champ w-auto" name="langueDefaut" id="langueDefaut">
        {#each data.langues as langue (langue.code)}
          <option value={langue.code} selected={langue.code === data.langueDefaut}>
            {langue.libelle}
          </option>
        {/each}
      </select>
      <button class="ui-bouton ui-bouton--secondaire ui-bouton--petit" type="submit">
        {t.enregistrer}
      </button>
    </form>
  </section>

  <!-- Message de résultat -->
  {#if form?.message}
    <p
      class={form.ok ? "ui-alerte ui-alerte--ok" : "ui-alerte ui-alerte--danger"}
      role={form.ok ? "status" : "alert"}
    >
      {form.message}
    </p>
  {/if}

  <!-- Sections du guide -->
  {#each data.sections as section (section.section)}
    <section class="ui-carte space-y-4">
      <div class="flex items-center justify-between">
        <h2 class="text-lg font-semibold">{section.libelle}</h2>
        {#if section.existe}
          <ConfirmationAction
            langue={data.langue}
            action="supprimer"
            cible={`${section.section}:${data.langueActive}`}
            libelle={t.supprimer}
            champs={{
              logementId: data.logement.id,
              section: section.section,
              langue: data.langueActive,
            }}
            classe="ui-bouton ui-bouton--fantome ui-bouton--petit text-danger"
          />
        {/if}
      </div>

      <form method="POST" action="?/enregistrer" class="space-y-3">
        <input type="hidden" name="logementId" value={data.logement.id} />
        <input type="hidden" name="section" value={section.section} />
        <input type="hidden" name="langue" value={data.langueActive} />

        <label class="ui-champ-groupe">
          <span class="ui-label">{t.titreSection}</span>
          <input
            class="ui-champ"
            name="titre"
            value={section.titre}
            maxlength="120"
            placeholder={t.titrePlaceholder}
          />
        </label>

        <label class="ui-champ-groupe">
          <span class="ui-label">{t.contenu}</span>
          <textarea
            class="ui-champ min-h-28"
            name="corps"
            maxlength="5000"
            placeholder={t.contenuPlaceholder}
          >{section.corps}</textarea>
        </label>

        <button class="ui-bouton ui-bouton--primaire ui-bouton--petit" type="submit">
          {t.enregistrerSection.replace("{section}", section.libelle)}
        </button>
      </form>
    </section>
  {/each}

  <a class="ui-lien-action text-sm" href="/hote/logements">{t.retourLogements}</a>
</main>
