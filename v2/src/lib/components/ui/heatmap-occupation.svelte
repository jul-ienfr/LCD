<script lang="ts">
  /**
   * Calendrier de chaleur d'occupation : une case = une nuit.
   * Les jours hors période sont laissés vides ; un dépassement (>100 %)
   * reste visible en couleur d'alerte.
   */
  type Cellule = {
    date: string;
    jour: number;
    dansPeriode: boolean;
    tauxOccupation: number | null;
    nuitsVendues: number;
    nuitsDisponibles: number;
  } | null;

  let {
    titre,
    note,
    joursSemaine,
    semaines,
    libelleDonnees,
    enteteDate,
    enteteOccupation,
    legende,
  }: {
    titre: string;
    note?: string;
    joursSemaine: string[];
    semaines: Cellule[][];
    libelleDonnees: string;
    enteteDate: string;
    enteteOccupation: string;
    legende: string;
  } = $props();

  const classe = (cellule: Cellule): string => {
    if (!cellule || !cellule.dansPeriode) return "bg-surface";
    if (cellule.tauxOccupation === null) return "bg-surface";
    if (cellule.tauxOccupation > 1) return "bg-danger/60";
    if (cellule.tauxOccupation >= 0.75) return "bg-accent/70";
    if (cellule.tauxOccupation >= 0.5) return "bg-accent/45";
    if (cellule.tauxOccupation >= 0.25) return "bg-accent/25";
    return "bg-accent/10";
  };

  const valeur = (cellule: Cellule): string =>
    cellule && cellule.dansPeriode && cellule.tauxOccupation !== null
      ? `${Math.round(cellule.tauxOccupation * 100)} %`
      : "—";

  const jours = $derived(semaines.flat().filter((cellule) => cellule !== null));
</script>

<figure class="ui-carte space-y-4">
  <figcaption>
    <h2 class="text-lg font-semibold">{titre}</h2>
    {#if note}
      <p class="mt-1 text-sm text-encre-douce">{note}</p>
    {/if}
  </figcaption>

  <div class="grid grid-cols-7 gap-1 text-center text-[10px] text-encre-faine">
    {#each joursSemaine as jour (jour)}
      <span>{jour}</span>
    {/each}
    {#each semaines as semaine}
      {#each semaine as cellule}
        {#if cellule}
          <div
            class="flex min-h-11 flex-col items-center justify-center rounded {classe(cellule)}"
            title={`${cellule.date} : ${valeur(cellule)}`}
            aria-label={`${cellule.date} : ${valeur(cellule)}`}
            role="img"
          >
            <span class="font-medium text-encre">{cellule.jour}</span>
          </div>
        {:else}
          <div aria-hidden="true"></div>
        {/if}
      {/each}
    {/each}
  </div>

  <p class="text-xs text-encre-douce">{legende}</p>

  <details class="text-sm">
    <summary class="cursor-pointer text-encre-douce">{libelleDonnees}</summary>
    <div class="mt-2 overflow-x-auto">
      <table class="ui-tableau">
        <thead>
          <tr>
            <th>{enteteDate}</th>
            <th class="text-end">{enteteOccupation}</th>
          </tr>
        </thead>
        <tbody>
          {#each jours as cellule (cellule!.date)}
            <tr>
              <td>{cellule!.date}</td>
              <td class="text-end">{valeur(cellule)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  </details>
</figure>
