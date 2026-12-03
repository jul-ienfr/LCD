<script lang="ts">
  import type { PageData } from "./$types";

  let { data, form }: { data: PageData; form: any } = $props();
  const d = $derived(data.d);

  const message = $derived.by(() => {
    if (!form) return null;
    if (form.erreur === "refuse") return { ton: "erreur", texte: d.refuse };
    if (form.erreur === "echec") return { ton: "erreur", texte: d.echecBox };
    const resultat = form.resultat;
    if (!resultat) return null;
    if (resultat.outcome === "performed") return { ton: "ok", texte: d.fait };
    if (resultat.outcome === "sans_effet")
      return { ton: "attention", texte: `${d.sansEffet} — ${d.sansEffetAide}` };
    if (resultat.outcome === "failed") return { ton: "erreur", texte: d.echecBox };
    if (resultat.reason === "hors_fenetre") return { ton: "attention", texte: d.refuseHorsFenetre };
    if (resultat.reason === "quota_depasse") return { ton: "attention", texte: d.refuseQuota };
    return { ton: "erreur", texte: d.refuseNonAutorise };
  });
</script>

<svelte:head><title>{d.titre}</title></svelte:head>

<section class="page">
  <header>
    <h1>{d.titre}</h1>
    {#if !data.invalide && data.logement}
      <p class="logement">{data.logement.nom}</p>
    {/if}
  </header>

  {#if data.invalide}
    <p class="message erreur">{d.horsFenetreAide}</p>
  {:else}
    {#if !data.fenetre?.ouverte}
      {#if data.fenetre}
        <div class="message attention" role="status">
          <strong>{data.fenetre.raison}</strong>
          <p>{d.horsFenetreAide}</p>
        </div>
      {/if}
    {/if}

    {#if message}
      <p class="message {message.ton}" role="status">{message.texte}</p>
    {/if}

    <h2>{d.etats}</h2>
    {#if data.etats.length === 0}
      <p class="vide">{d.aucunEtat}</p>
    {:else}
      <ul class="etats">
        {#each data.etats as etat (etat.cible)}
          <li class:periem={etat.periem}>
            <div class="entete">
              <strong>{etat.cible}</strong>
              <span class="age" title={etat.periem ? d.perimeAide : ""}>
                {etat.age}{#if etat.periem} · {d.perime}{/if}
              </span>
            </div>
            <div class="valeur">{etat.valeur ?? d.jamaisRecu}</div>

            {#if etat.pilotable}
              <form method="POST" action="?/commander" class="commande">
                <input type="hidden" name="token" value={data.token} />
                <input type="hidden" name="capacite" value={etat.capacite} />
                <input type="hidden" name="cible" value={etat.cible} />
                <input type="hidden" name="ref" value={etat.ref} />

                {#if etat.capacite === "lumieres"}
                  <button name="valeur" value="true">{d.allumer}</button>
                  <button name="valeur" value="false">{d.eteindre}</button>
                {:else if etat.capacite === "ouvrir_porte"}
                  <!-- La box refuse une ouverture sans confirmation
                       explicite. La case est donc obligatoire : un clic
                       seul ne peut pas ouvrir une porte. -->
                  <label class="confirmation">
                    <input type="checkbox" name="confirme" required />
                    {d.ouvrirPorteAide}
                  </label>
                  <button name="valeur" value="true" class="danger">
                    {d.ouvrirPorte}
                  </button>
                {:else}
                  <input
                    type="number"
                    name="valeur"
                    step="0.5"
                    min="10"
                    max="32"
                    value={etat.valeur ?? 20}
                    aria-label={etat.cible}
                  />
                  <button type="submit">{d.appliquer}</button>
                {/if}
              </form>
            {:else if !data.fenetre?.ouverte}
              <small class="aide">{d.lectureSeuleAide}</small>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
  {/if}
</section>

<style>
  .page { max-width: 40rem; margin: 0 auto; padding: 1rem; }
  h1 { font-size: 1.5rem; margin: 0; }
  h2 { font-size: 1.1rem; margin: 1.5rem 0 0.5rem; }
  .logement { color: #555; margin: 0.25rem 0 0; }
  .aide { color: #555; font-size: 0.9rem; }
  .vide { color: #555; font-style: italic; }
  .message { padding: 0.75rem; border-radius: 0.5rem; margin: 0.75rem 0; }
  .message p { margin: 0.25rem 0 0; }
  .message.ok { background: #e8f5e9; color: #1b5e20; }
  .message.attention { background: #fff8e1; color: #7a5b00; }
  .message.erreur { background: #fdecea; color: #8c1d18; }
  .etats { list-style: none; padding: 0; margin: 0; display: grid; gap: 0.75rem; }
  .etats li { border: 1px solid #ddd; border-radius: 0.5rem; padding: 0.75rem; }
  .etats li.periem { border-style: dashed; opacity: 0.85; }
  .entete { display: flex; justify-content: space-between; align-items: baseline; }
  .age { font-size: 0.8rem; color: #666; }
  .valeur { font-size: 1.4rem; margin: 0.25rem 0 0.5rem; }
  .commande { display: flex; gap: 0.5rem; flex-wrap: wrap; align-items: center; }
  button {
    min-height: 44px; min-width: 44px; padding: 0 0.75rem;
    border-radius: 0.4rem; border: 1px solid #bbb; background: #fff;
    font-size: 1rem; cursor: pointer;
  }
  button.danger { border-color: #b3261e; color: #b3261e; }
  .confirmation { display: flex; gap: 0.5rem; align-items: center; font-size: 0.9rem; }
  .confirmation input { width: 24px; height: 24px; }
  input[type="number"] { min-height: 44px; width: 6rem; font-size: 1rem; }
  @media (max-width: 320px) {
    .page { padding: 0.5rem; }
    .commande button { flex: 1 1 100%; }
  }
</style>
