<script lang="ts">
  import type { PageData } from "./$types";

  let { data, form }: { data: PageData; form: any } = $props();
  const d = $derived(data.d);
  const logement = $derived(data.logement);

  /** La remise n'agit qu'en dégressif : on le dit plutôt que de la cacher. */
  const remiseUtile = $derived(logement?.politique === "degressif");

  // `$derived` : `d` est une valeur réactive, pas une constante de module.
  const noms = $derived<Record<string, string>>({
    grille_courante: d.politiqueGrille,
    pleine_nuit: d.politiquePleineNuit,
    degressif: d.politiqueDegressif,
  });
</script>

<svelte:head><title>{d.politiqueTitre}</title></svelte:head>

<section class="page">
  <header>
    <h1>{d.politiqueTitre}</h1>
    <p class="aide">{d.politiqueAide}</p>
  </header>

  {#if form?.message}
    <p class="message" class:ok={form.ok} class:erreur={form.ok === false} role="status">
      {form.message}
    </p>
  {/if}

  {#if !logement}
    <p class="vide">{d.aucunLogement}</p>
  {:else}
    {#if data.logements.length > 1}
      <form method="get" class="choix">
        <label for="logement">{d.choixLogement}</label>
        <select id="logement" name="logement">
          {#each data.logements as l (l.id)}
            <option value={l.id} selected={l.id === logement.id}>{l.nom}</option>
          {/each}
        </select>
        <button type="submit">{d.appliquer}</button>
      </form>
    {/if}

    <form method="POST" action="?/enregistrer" class="carte">
      <input type="hidden" name="logementId" value={logement.id} />

      <fieldset>
        <legend>{d.politiqueTitre}</legend>
        {#each data.polititiques as politique (politique)}
          <label class="option">
            <input
              type="radio"
              name="politique"
              value={politique}
              checked={logement.politique === politique}
            />
            <span>
              <strong>{noms[politique] ?? politique}</strong>
              <small class="aide">{d[`aide_${politique}` as keyof typeof d] ?? ""}</small>
            </span>
          </label>
        {/each}
      </fieldset>

      <label class="champ">
        {d.politiqueRemise}
        <input
          type="number"
          name="remiseBp"
          min="0"
          max={data.remiseMax / 100}
          step="1"
          value={Math.round(logement.remiseBp / 100)}
        />
        <small class="aide">
          {d.politiqueRemiseAide}
          {#if !remiseUtile} — {d.politiqueRemiseSansEffet}{/if}
        </small>
      </label>

      <button type="submit" class="primaire">{d.enregistrer}</button>
    </form>
  {/if}
</section>

<style>
  .page { max-width: 40rem; margin: 0 auto; padding: 1rem; }
  h1 { font-size: 1.5rem; margin: 0 0 0.25rem; }
  .aide { color: #555; font-size: 0.9rem; margin: 0.15rem 0 0; display: block; }
  .vide { color: #555; font-style: italic; }
  .message { padding: 0.75rem; border-radius: 0.5rem; margin: 0.75rem 0; }
  .message.ok { background: #e8f5e9; color: #1b5e20; }
  .message.erreur { background: #fdecea; color: #8c1d18; }
  .choix { display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap; margin-bottom: 1rem; }
  .carte { display: grid; gap: 1rem; border: 1px solid #ddd; border-radius: 0.5rem; padding: 1rem; }
  fieldset { border: none; padding: 0; margin: 0; display: grid; gap: 0.5rem; }
  legend { font-weight: 600; padding: 0; margin-bottom: 0.5rem; }
  .option { display: flex; gap: 0.6rem; align-items: flex-start; padding: 0.5rem; border: 1px solid #eee; border-radius: 0.4rem; cursor: pointer; }
  .option input { width: 24px; height: 24px; margin-top: 0.1rem; }
  .champ { display: grid; gap: 0.25rem; font-size: 0.95rem; }
  .champ input { min-height: 44px; width: 8rem; font-size: 1rem; padding: 0 0.5rem; }
  button {
    min-height: 44px; min-width: 44px; padding: 0 0.9rem;
    border-radius: 0.4rem; border: 1px solid #bbb; background: #fff;
    font-size: 1rem; cursor: pointer;
  }
  button.primaire { background: #1b5e20; color: #fff; border-color: #1b5e20; justify-self: start; }
  @media (max-width: 360px) { .page { padding: 0.5rem; } }
</style>
