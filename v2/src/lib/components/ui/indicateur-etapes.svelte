<script lang="ts">
  /**
   * Indicateur d'étapes numérotées (T020).
   *
   * HTML d'abord : une liste ordonnée (`<ol>`) de `<li>`, aucun JavaScript,
   * aucun état client. L'étape en cours porte `aria-current="step"` — c'est la
   * seule information nécessaire aux technologies d'assistance.
   *
   * Les couleurs ne portent jamais l'information seules : le numéro d'ordre et
   * le libellé textuel restent lisibles sans CSS, et l'étape courante est
   * annoncée en toutes lettres aux lecteurs d'écran. L'étape active reprend
   * `ui-puce-active` (contraste `--accent-fonce` sur `--accent-douce`, cible
   * 44 px) ; l'étape inactive n'est pas cliquable et reste neutre, sans
   * affordance de survol trompeuse.
   *
   * Les libellés viennent du catalogue invité (section `composants`), résolu
   * côté serveur et passés par la page : aucune table de langues ici (spec 010).
   */

  interface EtapeIndicateur {
    /** Identifiant stable, comparé à `active`. */
    id: string;
    /** Libellé visible de l'étape. */
    libelle: string;
  }

  let {
    etapes,
    active,
    libelle,
    enCours,
  }: {
    etapes: EtapeIndicateur[];
    /** `id` de l'étape en cours ; aucune si l'identifiant est inconnu. */
    active: string;
    /** Nom accessible de la liste (catalogue `composants`). */
    libelle: string;
    /** Annonce de l'étape en cours (catalogue `composants`). */
    enCours: string;
  } = $props();
</script>

<ol
  class="flex flex-wrap items-center gap-2"
  aria-label={libelle}
  data-indicateur-etapes
>
  {#each etapes as etape, index (etape.id)}
    <li
      class="flex min-h-11 flex-wrap items-center gap-2 {etape.id === active
        ? 'ui-puce-active'
        : 'rounded-full border border-bordure px-3 py-1 text-sm text-encre-douce'}"
      aria-current={etape.id === active ? "step" : undefined}
    >
      <span
        class="grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold {etape.id ===
        active
          ? 'bg-accent text-sur-accent'
          : 'bg-surface-2 text-encre-douce'}"
        aria-hidden="true">{index + 1}</span
      >
      <span>{etape.libelle}</span>
      {#if etape.id === active}
        <span class="sr-only">— {enCours}</span>
      {/if}
    </li>
  {/each}
</ol>
