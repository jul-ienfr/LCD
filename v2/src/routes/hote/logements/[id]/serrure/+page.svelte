<script lang="ts">
  import { formaterMessage as tf } from "@/lib/i18n/message";
  import type { ActionData, PageData } from "./$types";
  import ConfirmationAction from "@/lib/components/ui/confirmation-action.svelte";

  let { data, form }: { data: PageData; form: ActionData } = $props();

  type Retour = {
    ok?: boolean;
    code?: string;
    codeAcces?: string;
    n?: number;
    message?: string;
  };

  const statuts = $derived(data.statuts);
  const t = $derived(data.t);
  const retour = $derived((form ?? null) as Retour | null);
  const message = $derived.by(() => {
    const f = retour;
    if (!f) return null;
    if (f.ok) {
      const valeurs = { code: f.codeAcces ?? "" };
      switch (f.code) {
        case "existant":
          return tf(t.okExistant, valeurs, data.langue);
        case "manuel":
          return tf(t.okManuel, valeurs, data.langue);
        case "programme":
          return tf(t.okProgramme, valeurs, data.langue);
        case "revoque":
          return tf(t.okRevoque, valeurs, data.langue);
      }
      return f.message ?? null;
    }
    switch (f.code) {
      case "reservation":
        return t.erreurReservation;
      case "dates":
        return t.erreurDates;
      case "creation":
        return t.erreurCreation;
      case "motif":
        return tf(t.erreurMotif, { n: f.n ?? 10 }, data.langue);
      case "introuvable":
        return t.erreurIntrouvable;
      case "acces":
        return t.erreurAcces;
      case "revocation":
        return t.erreurRevocation;
    }
    return f.message ?? null;
  });
</script>

<svelte:head>
  <title>{tf(t.titrePage, { nom: data.logement.nom }, data.langue)}</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-3xl space-y-8 px-6 py-12">
  <header class="flex flex-wrap items-end justify-between gap-4">
    <div class="space-y-2">
      <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">
        {tf(t.surtitre, { code: data.logement.code }, data.langue)}
      </p>
      <h1 class="text-3xl font-semibold tracking-tight">
        {tf(t.titre, { nom: data.logement.nom }, data.langue)}
      </h1>
      <p class="text-encre-douce">
        {t.description}
      </p>
    </div>
    <a class="ui-lien-action text-sm" href="/hote/logements/{data.logement.id}">
      {t.retour}
    </a>
  </header>

  {#if message}
    <p
      class={retour?.ok ? "ui-alerte ui-alerte--ok" : "ui-alerte ui-alerte--danger"}
      role={retour?.ok ? "status" : "alert"}
    >
      {message}
    </p>
  {/if}

  <p class="text-sm text-encre-douce">
    {t.serrure}
    {#if data.serrureDisponible}
      <strong>{t.configuree}</strong> - {t.configureeAide}
    {:else}
      <strong>{t.nonConfiguree}</strong> - {t.nonConfigureeAide}
    {/if}
  </p>

  <!-- Créer un code pour une réservation -->
  <section class="ui-carte space-y-4">
    <div>
      <h2 class="text-lg font-semibold">{t.reserverTitre}</h2>
      <p class="mt-1 text-sm text-encre-douce">
        {t.reserverAide}
      </p>
    </div>

    {#if data.reservations.length === 0}
      <p class="text-sm text-encre-faine">
        {t.aucuneReservation}
      </p>
    {:else}
      <ul class="space-y-3">
        {#each data.reservations as reservation (reservation.id)}
          <li class="rounded border border-bordure p-3">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div class="text-sm">
                <p class="font-medium">
                  {reservation.ref} - {reservation.clientNom}
                </p>
                <p class="text-encre-douce">
                  {tf(
                    t.duAu,
                    {
                      debut: reservation.debut,
                      fin: reservation.fin,
                      statut: statuts[reservation.statut] ?? reservation.statut,
                    },
                    data.langue,
                  )}
                </p>
              </div>
              {#if reservation.aUnCode}
                <span class="ui-etiquette">{t.codeActif}</span>
              {:else}
                <form method="POST" action="?/creer" class="flex items-end gap-2">
                  <input type="hidden" name="logementId" value={data.logement.id} />
                  <input type="hidden" name="reservationId" value={reservation.id} />
                  <div>
                    <label
                      class="ui-label"
                      for="serrure-{reservation.id}"
                    >
                      {t.serrureFacultatif}
                    </label>
                    <input
                      class="ui-champ"
                      id="serrure-{reservation.id}"
                      name="serrureId"
                      placeholder="nuki-123"
                      autocomplete="off"
                    />
                  </div>
                  <button class="ui-bouton ui-bouton--secondaire" type="submit">
                    {t.creerCode}
                  </button>
                </form>
              {/if}
            </div>
          </li>
        {/each}
      </ul>
    {/if}
  </section>

  <!-- Créer un code pour une plage libre -->
  <section class="ui-carte space-y-4">
    <div>
      <h2 class="text-lg font-semibold">{t.plageTitre}</h2>
      <p class="mt-1 text-sm text-encre-douce">
        {t.plageAide}
      </p>
    </div>
    <form method="POST" action="?/creer" class="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="logementId" value={data.logement.id} />
      <div>
        <label class="ui-label" for="arrivee">{t.arrivee}</label>
        <input class="ui-champ" id="arrivee" name="arrivee" type="date" required />
      </div>
      <div>
        <label class="ui-label" for="depart">{t.depart}</label>
        <input class="ui-champ" id="depart" name="depart" type="date" required />
      </div>
      <div class="sm:col-span-2">
        <label class="ui-label" for="serrure-plage">{t.serrureFacultatif}</label>
        <input
          class="ui-champ"
          id="serrure-plage"
          name="serrureId"
          placeholder="nuki-123"
          autocomplete="off"
        />
      </div>
      <div class="sm:col-span-2">
        <button class="ui-bouton ui-bouton--primaire" type="submit">
          {t.creerCode}
        </button>
      </div>
    </form>
  </section>

  <!-- Accès du logement -->
  <section class="ui-carte space-y-4">
    <h2 class="text-lg font-semibold">{t.codesTitre}</h2>

    {#if data.acces.length === 0}
      <p class="text-sm text-encre-faine">{t.aucunCode}</p>
    {:else}
      <ul class="space-y-3">
        {#each data.acces as acces (acces.id)}
          <li class="rounded border border-bordure p-3">
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div class="space-y-1 text-sm">
                <p class="font-mono text-lg font-semibold">{acces.code}</p>
                <p class="text-encre-douce">
                  {acces.fournisseur} · {acces.libelleStatut} · {acces.ref}
                </p>
                <p class="text-encre-faine">
                  {tf(
                    t.valideDuAu,
                    { debut: acces.valideDe, fin: acces.valideA },
                    data.langue,
                  )}
                </p>
                {#if acces.revoquePar}
                  <p class="text-encre-faine">
                    {tf(
                      t.revoqueLePar,
                      { date: acces.revoqueLe, par: acces.revoquePar },
                      data.langue,
                    )}
                  </p>
                {/if}
              </div>

              {#if acces.statut === "actif"}
                {#snippet motifRevocation()}
                  <label class="ui-label" for="motif-{acces.id}">
                    {t.motifRevocation}
                  </label>
                  <textarea
                    class="ui-champ"
                    id="motif-{acces.id}"
                    name="motif"
                    rows="2"
                    minlength="10"
                    required
                    placeholder={t.motifPlaceholder}
                  ></textarea>
                {/snippet}
                <ConfirmationAction
                  langue={data.langue}
                  action="revoquer"
                  cible={acces.id}
                  libelle={t.revoquer}
                  champs={{ accesId: acces.id }}
                  contenu={motifRevocation}
                  classe="ui-bouton ui-bouton--danger"
                />
              {/if}
            </div>
          </li>
        {/each}
      </ul>
    {/if}
  </section>

  <a class="ui-lien-action text-sm" href="/hote/logements/{data.logement.id}">
    {t.retourDetail}
  </a>
</main>
