<script lang="ts">
  /**
   * Sélecteur de langue public (T035).
   *
   * Un lien GET `?lang=xx` par langue publiée : aucun JavaScript, aucun menu
   * déroulant dépendant du client, la langue est résolue côté serveur
   * (`langueRequetePublique`). Chaque lien conserve le chemin courant
   * (`chemin`), porte `hreflang`, et la langue active est signalée par
   * `aria-current="true"` — jamais par la seule couleur. Le nom accessible
   * est fourni par l'appelant (catalogue invité, clé `choisirLangue`).
   *
   * Cibles ≥ 44 px (`ui-puce` / `ui-puce-active`, `min-w-11`), libellés lisibles :
   * le code visible est complété par le nom natif de la langue en texte pour
   * lecteurs d'écran, ce qui satisfait « label in name ». Les deux classes de
   * puce garantissent le contraste du texte (`--accent-fonce` sur
   * `--accent-douce`) relevé par axe en T080.
   */
  import {
    LANGUES_PUBLIQUES,
    type LanguePublique,
  } from "@/domain/page-publique";
  import { langueInfo } from "@/domain/langue";

  let {
    langue,
    libelle,
    langues = LANGUES_PUBLIQUES,
    chemin = "",
    classes = "flex flex-wrap items-center gap-1",
  }: {
    /** Langue affichée par la page. */
    langue: LanguePublique;
    /** Nom accessible du repère `nav`, traduit par l'appelant. */
    libelle: string;
    /** Langues proposées, dans l'ordre d'affichage. */
    langues?: readonly LanguePublique[];
    /** Chemin conservé par les liens (par défaut : URL courante, requête ôtée). */
    chemin?: string;
    /** Classes du conteneur : la page décide de la place du sélecteur. */
    classes?: string;
  } = $props();

  /** Noms natifs : un lien de langue se lit dans la langue qu'il propose. */
  const nomLangue = (code: LanguePublique): string => langueInfo(code).nom;
</script>

<nav class={classes} aria-label={libelle} data-selecteur-langue>
  {#each langues as code (code)}
    <a
      class="min-w-11 font-semibold uppercase tracking-wide {code === langue
        ? 'ui-puce-active'
        : 'ui-puce'}"
      href={`${chemin}?lang=${code}`}
      hreflang={code}
      lang={code}
      aria-current={code === langue ? "true" : undefined}
    >
      {code}
      <span class="sr-only">&nbsp;{nomLangue(code)}</span>
    </a>
  {/each}
</nav>
