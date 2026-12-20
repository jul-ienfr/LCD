<script lang="ts">
  import { page } from "$app/state";
  import { LANGUES_PUBLIQUES } from "@/domain/page-publique";
  import { formaterMessage as tf } from "@/lib/i18n/message";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
  const t = $derived(data.t);

  const etat = $derived(page.url.searchParams.get("police"));
  const retour = $derived(
    `/voyageur?t=${encodeURIComponent(data.token)}&lang=${data.langue}`,
  );
</script>

<svelte:head>
  <title>{t.titreMeta}</title>
  <meta name="robots" content="noindex, nofollow" />
</svelte:head>

<main id="contenu" class="mx-auto max-w-2xl space-y-8 px-6 py-12">
  {#if data.indisponible}
    <h1 class="text-3xl font-semibold tracking-tight">{t.titre}</h1>
    <p role="status" class="ui-alerte ui-alerte--alerte">
      {t.indisponible}
    </p>
    <a class="ui-lien-action text-sm" href="/voyageur">{t.retourEspace}</a>
  {:else if data.reservation}
    <header class="space-y-2">
      <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">{t.espaceVoyageur}</p>
      <h1 class="text-3xl font-semibold tracking-tight">{t.titre}</h1>
      <p class="text-encre-douce">
        {tf(t.sejourResume, {
          ref: data.reservation.ref,
          debut: data.reservation.debut,
          fin: data.reservation.fin,
        }, data.langue)}
        {t.consigneFiches}
      </p>
      <nav aria-label={t.langue} class="flex flex-wrap gap-2 pt-1">
        {#each LANGUES_PUBLIQUES as code (code)}
          <a aria-current={code === data.langue ? "true" : undefined} class={code === data.langue ? "ui-etiquette bg-encre text-fond" : "ui-etiquette-ui"} href={`/voyageur/police?t=${encodeURIComponent(data.token)}&lang=${code}`}>
            {code.toUpperCase()}
          </a>
        {/each}
      </nav>
    </header>

    {#if etat === "ok"}<p role="status" class="ui-alerte ui-alerte--succes">{t.ficheEnregistree}</p>{/if}
    {#if etat === "erreur"}<p role="alert" class="ui-alerte ui-alerte--danger">{t.ficheErreur}</p>{/if}
    {#if etat === "complet"}<p role="status" class="ui-alerte ui-alerte--alerte">{t.fichesCompletes}</p>{/if}

    <section class="ui-carte">
      <h2 class="text-lg font-semibold">{tf(t.fichesRecues, { recues: data.fiches.length, total: data.reservation.voyageurs }, data.langue)}</h2>
      {#if data.fiches.length > 0}
        <ul class="mt-3 space-y-1 text-sm">
          {#each data.fiches as fiche (fiche.id)}
            <li>
              {fiche.prenoms} {fiche.nom} — {tf(t.recueLe, { date: fiche.createdAt }, data.langue)}
              <span
                class={fiche.verificationStatut === "verifiee"
                  ? "ui-badge ui-badge--ok"
                  : fiche.verificationStatut === "refusee"
                    ? "ui-badge ui-badge--danger"
                    : "ui-badge"}
              >
                {fiche.verificationStatut === "verifiee"
                  ? t.statutVerifiee
                  : fiche.verificationStatut === "refusee"
                    ? t.statutRefusee
                    : t.statutAControler}
              </span>
              {#if fiche.motifRefus}
                <span class="block text-xs text-encre-faine">{fiche.motifRefus}</span>
              {/if}
            </li>
          {/each}
        </ul>
      {/if}
      <p class="mt-3 text-xs text-encre-faine">
        {t.conservation}
      </p>
    </section>

    {#if data.restantes > 0}
      <form method="POST" class="ui-carte space-y-4">
        <input type="hidden" name="token" value={data.token} />
        <input type="hidden" name="langue" value={data.langue} />
        <input type="hidden" name="ref" value={data.ref} />
        <h2 class="text-lg font-semibold">{tf(t.ficheNumero, { numero: data.fiches.length + 1, total: data.reservation.voyageurs }, data.langue)}</h2>
        <div class="grid gap-4 sm:grid-cols-2">
          <label class="ui-champ-groupe"><span class="ui-label">{t.nom}</span><input class="ui-champ" name="nom" autocomplete="family-name" maxlength="120" minlength="2" required /></label>
          <label class="ui-champ-groupe"><span class="ui-label">{t.prenoms}</span><input class="ui-champ" name="prenoms" autocomplete="given-name" maxlength="120" minlength="2" required /></label>
          <label class="ui-champ-groupe"><span class="ui-label">{t.dateNaissance}</span><input class="ui-champ" name="dateNaissance" type="date" max={new Date().toISOString().slice(0, 10)} required /></label>
          <label class="ui-champ-groupe"><span class="ui-label">{t.lieuNaissance}</span><input class="ui-champ" name="lieuNaissance" maxlength="160" minlength="2" required /></label>
          <label class="ui-champ-groupe"><span class="ui-label">{t.nationalite}</span><input class="ui-champ" name="nationalite" autocomplete="country-name" maxlength="80" minlength="2" required /></label>
          <label class="ui-champ-groupe"><span class="ui-label">{t.telephone}</span><input class="ui-champ" name="telephone" type="tel" autocomplete="tel" maxlength="24" required /></label>
        </div>
        <label class="ui-champ-groupe"><span class="ui-label">{t.domicile}</span><input class="ui-champ" name="domicile" autocomplete="street-address" maxlength="240" minlength="5" required /></label>
        <label class="ui-champ-groupe"><span class="ui-label">{t.email}</span><input class="ui-champ" name="email" type="email" autocomplete="email" maxlength="254" /></label>
        <p class="text-xs text-encre-faine">{t.champsObligatoires}</p>
        <button class="ui-bouton ui-bouton--primaire" type="submit">{t.enregistrer}</button>
      </form>
    {/if}

    <a class="ui-lien-action text-sm" href={retour}>{t.retourSejour}</a>
  {/if}
</main>
