<script lang="ts">
  /**
   * Graphique à barres, SVG-free et sans dépendance : des blocs HTML suffisent.
   *
   * Accessibilité : les barres sont décoratives (`aria-hidden`), les valeurs
   * restent lisibles dans le tableau dépliable. Aucune information n'est
   * portée par la couleur seule.
   */
  let {
    titre,
    note,
    points,
    formatValeur,
    libelleDonnees,
    enteteLibelle,
    enteteValeur,
  }: {
    titre: string;
    note?: string;
    points: { libelle: string; valeur: number; info?: string }[];
    formatValeur: (valeur: number) => string;
    libelleDonnees: string;
    enteteLibelle: string;
    enteteValeur: string;
  } = $props();

  const maximum = $derived(
    Math.max(1, ...points.map((point) => Math.max(0, point.valeur))),
  );
</script>

<figure class="ui-carte space-y-4">
  <figcaption>
    <h2 class="text-lg font-semibold">{titre}</h2>
    {#if note}
      <p class="mt-1 text-sm text-encre-douce">{note}</p>
    {/if}
  </figcaption>

  <!-- La zone est défilable : elle doit rester atteignable au clavier. -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div
    class="flex h-48 items-end gap-1 overflow-x-auto pb-1"
    role="region"
    tabindex="0"
    aria-label={`${titre} — ${libelleDonnees}`}
  >
    {#each points as point (point.libelle)}
      <div class="flex min-w-8 flex-1 flex-col items-center justify-end gap-1">
        <div class="flex h-36 w-full items-end">
          <div
            class="w-full rounded-t bg-accent/70"
            aria-hidden="true"
            style={`height: ${Math.max(
              2,
              Math.round((Math.max(0, point.valeur) / maximum) * 100),
            )}%`}
            title={`${point.libelle} : ${formatValeur(point.valeur)}`}
          ></div>
        </div>
        <span class="text-[10px] leading-tight text-encre-faine">
          {point.libelle}
        </span>
      </div>
    {/each}
  </div>

  <details class="text-sm">
    <summary class="cursor-pointer text-encre-douce">{libelleDonnees}</summary>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div
      class="mt-2 overflow-x-auto"
      role="region"
      tabindex="0"
      aria-label={`${titre} — ${enteteLibelle}`}
    >
      <table class="ui-tableau">
        <thead>
          <tr>
            <th>{enteteLibelle}</th>
            <th class="text-end">{enteteValeur}</th>
          </tr>
        </thead>
        <tbody>
          {#each points as point (point.libelle)}
            <tr>
              <td>{point.libelle}</td>
              <td class="text-end">{formatValeur(point.valeur)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  </details>
</figure>
