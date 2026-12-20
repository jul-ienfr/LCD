<script lang="ts">
  /**
   * Lien d'évitement « Aller au contenu » (T017).
   *
   * Premier élément focusable d'une page : il amène le focus clavier sur le
   * repère `main` (`#contenu`) sans traverser la navigation. La classe
   * `.lien-evitement` (masqué hors focus) est définie dans `src/app.css`.
   *
   * Le layout global (`+layout.svelte`) en rend déjà un : ne pas le dupliquer
   * sur une route qui hérite du layout, au risque d'annoncer deux fois le même
   * lien aux lecteurs d'écran. Cette brique sert aux surfaces rendues hors
   * layout ou à un futur passage du layout sur la primitive.
   *
   * Le texte est toujours fourni par l'appelant (catalogue invité `commun`,
   * clé `allerAuContenu`) : aucune table de langues ici (spec 010).
   */

  let {
    cible = "#contenu",
    libelle,
  }: {
    /** Identifiant de la cible, avec son `#`. */
    cible?: string;
    /** Texte du lien, traduit par l'appelant. */
    libelle: string;
  } = $props();
</script>

<a class="lien-evitement" href={cible} data-lien-evitement>{libelle}</a>
