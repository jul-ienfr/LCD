
  <script lang="ts">
  import { formaterMessage as tf } from "@/lib/i18n/message";
  import type { PageData } from "./$types";
  

  let { data }: { data: PageData } = $props();

  const t = $derived(data.t);

  const classes: Record<string, string> = {
    attendue: "ui-badge ui-badge--alerte",
    recue: "ui-badge ui-badge--accent",
    restituee: "ui-badge",
    retenue: "ui-badge ui-badge--danger",
  };
</script>

<svelte:head>
  <title>{t.titrePage}</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-5xl space-y-8 px-6 py-12">
  <header class="space-y-2">
    <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">
      {t.espace}
    </p>
    <h1 class="text-3xl font-semibold tracking-tight">{tf(t.titre, { mois: data.moisLibelle }, data.langue)}</h1>
    <p class="text-encre-douce">{t.description}</p>
  </header>

  <div class="flex flex-wrap items-center gap-3">
    <a class="ui-bouton ui-bouton--secondaire ui-bouton--petit" href={data.precedent}>{t.precedent}</a>
    <a class="ui-bouton ui-bouton--secondaire ui-bouton--petit" href={data.courant}>{t.courant}</a>
    <a class="ui-bouton ui-bouton--secondaire ui-bouton--petit" href={data.suivant}>{t.suivant}</a>
    <a class="ui-lien-action ms-auto text-sm" href={`/hote/planning?mois=${data.mois}`}>{t.planning}</a>
  </div>

  {#if data.caution === "creee"}
    <p role="status" class="ui-alerte ui-alerte--ok">{t.creee}</p>
  {:else if data.caution === "empreinte_ok"}
    <p role="status" class="ui-alerte ui-alerte--ok">{t.maj}</p>
  {:else if data.caution === "empreinte_annulee"}
    <p role="alert" class="ui-alerte ui-alerte--danger">{t.erreurMaj}</p>
  {:else if data.caution === "ok"}
    <p role="status" class="ui-alerte ui-alerte--ok">{t.maj}</p>
  {:else if data.caution === "erreur"}
    <p role="alert" class="ui-alerte ui-alerte--danger">{t.erreurMaj}</p>
  {/if}

  {#if data.validation === "en_attente"}
    <p role="status" class="ui-alerte ui-alerte--ok">
      {t.validationAttente}
    </p>
  {:else if data.validation === "approuvee"}
    <p role="status" class="ui-alerte ui-alerte--ok">{t.validationApprouvee}</p>
  {:else if data.validation === "rejetee"}
    <p role="status" class="ui-alerte ui-alerte--ok">{t.validationRejetee}</p>
  {:else if data.validation === "soi"}
    <p role="alert" class="ui-alerte ui-alerte--danger">{t.validationSoi}</p>
  {:else if data.validation === "erreur"}
    <p role="alert" class="ui-alerte ui-alerte--danger">{t.validationErreur}</p>
  {/if}

  {#if data.peutValider && data.validations.length > 0}
    <section class="ui-carte space-y-4 border-alerte">
      <div>
        <h2 class="text-lg font-semibold">{t.doubleTitre}</h2>
        <p class="mt-1 text-sm text-encre-douce">{tf(t.doubleAide, { seuil: data.seuilValidation }, data.langue)}</p>
      </div>
      <ul class="space-y-3">
        {#each data.validations as validation (validation.id)}
          <li class="rounded-xl border border-bordure bg-surface-2 p-4">
            <p class="font-medium">
              {tf(t.retenueLigne, { reservation: validation.reservation, montant: validation.montant }, data.langue)}
            </p>
            <p class="mt-1 text-sm text-encre-douce">
              {tf(t.demandePar, { demandeur: validation.demandeur, date: validation.demandeLe }, data.langue)}
              {#if validation.motif}· {t.motifCourt} : {validation.motif}{/if}
            </p>
            {#if validation.soi}
              <p class="mt-2 text-sm text-alerte">
                {t.demandeurAvert}
              </p>
            {:else}
              <div class="mt-3 flex flex-wrap items-end gap-3">
                <form method="POST" action="?/deciderValidation">
                  <input type="hidden" name="mois" value={data.mois} />
                  <input type="hidden" name="validationId" value={validation.id} />
                  <input type="hidden" name="decision" value="approuvee" />
                  <button class="ui-bouton ui-bouton--primaire ui-bouton--petit" type="submit">
                    {t.approuverAppliquer}
                  </button>
                </form>
                <form class="flex flex-wrap items-end gap-2" method="POST" action="?/deciderValidation">
                  <input type="hidden" name="mois" value={data.mois} />
                  <input type="hidden" name="validationId" value={validation.id} />
                  <input type="hidden" name="decision" value="rejetee" />
                  <label class="text-xs text-encre-douce">
                    {t.motifRefus}
                    <input class="ui-champ ms-2" name="motifDecision" maxlength="500" />
                  </label>
                  <button class="ui-bouton ui-bouton--secondaire ui-bouton--petit" type="submit">
                    {t.rejeter}
                  </button>
                </form>
              </div>
            {/if}
          </li>
        {/each}
      </ul>
    </section>
  {/if}

  <section class="grid gap-4 sm:grid-cols-3">
    <div class="ui-carte">
      <p class="text-sm text-encre-faine">{t.cautionsMois}</p>
      <p class="mt-1 text-2xl font-semibold">{data.reservations.filter((r) => r.caution).length}</p>
    </div>
    <div class="ui-carte">
      <p class="text-sm text-encre-faine">{t.montantTotal}</p>
      <p class="mt-1 text-2xl font-semibold">{data.totalCaution}</p>
    </div>
    <div class="ui-carte">
      <p class="text-sm text-encre-faine">{t.retenu}</p>
      <p class="mt-1 text-2xl font-semibold">{data.totalRetenu}</p>
    </div>
  </section>

  {#if data.sansCaution.length > 0}
    <section class="ui-carte space-y-4">
      <div>
        <h2 class="text-lg font-semibold">{t.creerTitre}</h2>
        <p class="mt-1 text-sm text-encre-douce">{t.creerAide}</p>
      </div>
      <form class="space-y-4" method="POST" action="?/creer">
        <input name="mois" type="hidden" value={data.mois} />
        <div class="grid gap-4 sm:grid-cols-2">
          <label class="space-y-2">
            <span class="ui-label">{t.reservation}</span>
            <select class="ui-champ" name="reservationId" required>
              {#each data.sansCaution as reservation (reservation.id)}
                <option value={reservation.id}>
                  {reservation.ref} · {reservation.debut} → {reservation.fin}
                </option>
              {/each}
            </select>
          </label>
          <label class="space-y-2">
            <span class="ui-label">{t.montant}</span>
            <input class="ui-champ" inputmode="decimal" name="montantEuros" placeholder="500" required />
          </label>
        </div>
        <label class="block space-y-2">
          <span class="ui-label">{t.notesFacultatif}</span>
          <textarea class="ui-champ min-h-16" name="notes"></textarea>
        </label>
        <button class="ui-bouton ui-bouton--primaire" type="submit">{t.creer}</button>
      </form>
      <form class="space-y-4 border-t border-bordure pt-4" method="POST" action="?/empreinte">
        <input name="mois" type="hidden" value={data.mois} />
        <div class="grid gap-4 sm:grid-cols-2">
          <label class="space-y-2">
            <span class="ui-label">{t.reservation}</span>
            <select class="ui-champ" name="reservationId" required>
              {#each data.sansCaution as reservation (reservation.id)}
                <option value={reservation.id}>
                  {reservation.ref} · {reservation.debut} → {reservation.fin}
                </option>
              {/each}
            </select>
          </label>
          <label class="space-y-2">
            <span class="ui-label">{t.montant}</span>
            <input class="ui-champ" inputmode="decimal" name="montantEuros" placeholder="500" required />
          </label>
        </div>
        <p class="text-xs text-encre-faine">{t.empreinteAide}</p>
        <button class="ui-bouton ui-bouton--secondaire" type="submit">{t.empreinte}</button>
      </form>
    </section>
  {/if}

  <section class="space-y-3">
    <h2 class="text-lg font-semibold">{t.cautionsResas}</h2>
    {#if data.reservations.length === 0}
      <p class="rounded-2xl border border-dashed border-bordure p-6 text-encre-douce">
        {t.aucuneResa}
      </p>
    {:else}
      <ul class="divide-y divide-bordure rounded-2xl border border-bordure bg-surface">
        {#each data.reservations as reservation (reservation.id)}
          <li class="space-y-3 p-4">
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p class="font-medium">
                  {reservation.ref}{reservation.client ? ` — ${reservation.client}` : ""}
                </p>
                <p class="text-sm text-encre-douce">
                  {reservation.debut} → {reservation.fin}
                  {reservation.caution ? ` · ${reservation.caution.montant}` : ` · ${t.aucuneCaution}`}
                </p>
                {#if reservation.caution}
                  <p class="mt-1 text-xs text-encre-faine">
                    {reservation.caution.dateReception ? `${tf(t.recueLe, { date: reservation.caution.dateReception }, data.langue)} · ` : ""}
                    {reservation.caution.dateRestitution ? `${tf(t.clotureeLe, { date: reservation.caution.dateRestitution }, data.langue)} · ` : ""}
                    {reservation.caution.montantRetenu ? `${tf(t.retenuLabel, { montant: reservation.caution.montantRetenu }, data.langue)} · ` : ""}
                    {reservation.caution.motif ? tf(t.motifLabel, { motif: reservation.caution.motif }, data.langue) : ""}
                  </p>
                  {#if reservation.caution.renouveleeLe}
                    <p class="mt-1 text-xs text-encre-faine">
                      {tf(t.renouveleeLe, { date: reservation.caution.renouveleeLe }, data.langue)}
                    </p>
                  {/if}
                  {#if reservation.caution.reprise?.requise}
                    <p class="mt-1 text-xs font-medium text-red-700" role="status">
                      {t.repriseRequise}
                    </p>
                  {:else if reservation.caution.reprise?.dateProchaine}
                    <p class="mt-1 text-xs text-encre-faine">
                      {tf(t.reprisePrevue, { date: reservation.caution.reprise.dateProchaine }, data.langue)}
                    </p>
                  {/if}
                  {#if reservation.caution.historique.length > 0}
                    <details class="mt-2 text-xs">
                      <summary class="cursor-pointer underline">{t.historique}</summary>
                      <ol class="mt-1 space-y-1 text-encre-faine">
                        {#each reservation.caution.historique as entree}
                          <li>
                            {entree.date} · {t.actionsCaution[entree.action] ?? entree.action}{entree.montant ? ` · ${entree.montant}` : ""} · {entree.qui}
                          </li>
                        {/each}
                      </ol>
                    </details>
                  {/if}
                {/if}
              </div>
              <span class={reservation.caution ? classes[reservation.caution.statut] : "ui-badge"}>
                {reservation.caution ? t.statuts[reservation.caution.statut] : t.aCreer}
              </span>
            </div>

            {#if reservation.caution?.statut === "attendue"}
              {#if reservation.caution.mode === "empreinte"}
                <p class="text-xs text-encre-faine">{t.empreinteAide}</p>
              {:else}
                <form method="POST" action="?/statut">
                  <input name="cautionId" type="hidden" value={reservation.caution.id} />
                  <input name="statut" type="hidden" value="recue" />
                  <input name="mois" type="hidden" value={data.mois} />
                  <button class="ui-bouton ui-bouton--secondaire ui-bouton--petit" type="submit">
                    {t.marquerRecue}
                  </button>
                </form>
              {/if}
            {:else if reservation.caution?.statut === "recue"}
              {#if reservation.caution.mode === "empreinte"}
                {#if reservation.caution.expireLe}
                  <p class="text-xs text-encre-faine">
                    {tf(t.empreinteValable, { date: reservation.caution.expireLe }, data.langue)}
                  </p>
                {/if}
                {#if reservation.caution.expireBientot || reservation.caution.expireAvantDepart}
                  <form method="POST" action="?/renouveler">
                    <input name="cautionId" type="hidden" value={reservation.caution.id} />
                    <input name="mois" type="hidden" value={data.mois} />
                    <button class="ui-bouton ui-bouton--secondaire ui-bouton--petit" type="submit">
                      {t.renouveler}
                    </button>
                  </form>
                {/if}
                <form class="flex flex-wrap items-end gap-2" method="POST" action="?/capturer">
                  <input name="cautionId" type="hidden" value={reservation.caution.id} />
                  <input name="mois" type="hidden" value={data.mois} />
                  <label class="text-xs text-encre-douce">
                    {t.retenue}
                    <input class="ui-champ ms-2 w-24" inputmode="decimal" name="montantRetenuEuros" placeholder="100" required />
                  </label>
                  <label class="text-xs text-encre-douce">
                    {t.motifCourt}
                    <input class="ui-champ ms-2" name="motifRetenue" placeholder={t.motifPlaceholder} required />
                  </label>
                  <button class="ui-bouton ui-bouton--danger ui-bouton--petit" type="submit">{t.capturer}</button>
                </form>
                <form method="POST" action="?/liberer">
                  <input name="cautionId" type="hidden" value={reservation.caution.id} />
                  <input name="mois" type="hidden" value={data.mois} />
                  <button class="ui-bouton ui-bouton--secondaire ui-bouton--petit" type="submit">
                    {t.libererEmpreinte}
                  </button>
                </form>
              {:else}
                <div class="flex flex-wrap items-end gap-3">
                  <form method="POST" action="?/statut">
                    <input name="cautionId" type="hidden" value={reservation.caution.id} />
                    <input name="statut" type="hidden" value="restituee" />
                    <input name="mois" type="hidden" value={data.mois} />
                    <button class="ui-bouton ui-bouton--secondaire ui-bouton--petit" type="submit">
                      {t.restituer}
                    </button>
                  </form>
                  <form class="flex flex-wrap items-end gap-2" method="POST" action="?/statut">
                    <input name="cautionId" type="hidden" value={reservation.caution.id} />
                    <input name="statut" type="hidden" value="retenue" />
                    <input name="mois" type="hidden" value={data.mois} />
                    <label class="text-xs text-encre-douce">
                      {t.retenue}
                      <input class="ui-champ ms-2 w-24" inputmode="decimal" name="montantRetenuEuros" placeholder="100" required />
                    </label>
                    <label class="text-xs text-encre-douce">
                      {t.motifCourt}
                      <input class="ui-champ ms-2" name="motifRetenue" placeholder={t.motifPlaceholder} required />
                    </label>
                    <button class="ui-bouton ui-bouton--danger ui-bouton--petit" type="submit">{t.retenir}</button>
                  </form>
                  <p class="basis-full text-xs text-encre-faine">
                    {tf(t.seuilAide, { seuil: data.seuilValidation }, data.langue)}
                  </p>
                </div>
              {/if}
            {:else if reservation.caution?.statut === "retenue" && reservation.caution.mode === "empreinte"}
              <form method="POST" action="?/rembourser">
                <input name="cautionId" type="hidden" value={reservation.caution.id} />
                <input name="mois" type="hidden" value={data.mois} />
                <button class="ui-bouton ui-bouton--secondaire ui-bouton--petit" type="submit">
                  {t.rembourser}
                </button>
              </form>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
  </section>
</main>
