<script lang="ts">
  /**
   * Navigation de la supervision plateforme.
   *
   * Les libellés viennent du catalogue staff (`navigation`), passés par la page
   * (`libelles`). Le repli français ne sert qu'aux écrans de supervision qui
   * n'ont pas encore été branchés sur le catalogue.
   */
  let {
    actif = "",
    libelles = {},
  }: {
    actif?: string;
    /** Libellés du catalogue staff (`navigation`) ; seules les chaînes servent. */
    libelles?: Record<string, unknown>;
  } = $props();

  const DEFAUT: Record<string, string> = {
    apparence: "Apparence",
    fournisseurs: "Fournisseurs",
    tenants: "Vue d’ensemble",
    espaces: "Espaces",
    modules: "Modules",
    maintenance: "Maintenance",
    journaux: "Journaux applicatifs",
    "voir-comme": "Voir comme",
    journal: "Journal global",
    systeme: "Système",
    secrets: "Secrets",
    audit: "Audit",
    retour: "Espace hôte",
  };

  const liens = [
    { id: "apparence", href: "/supervision/apparence" },
    { id: "fournisseurs", href: "/supervision/fournisseurs" },
    { id: "tenants", href: "/supervision" },
    { id: "espaces", href: "/supervision/espaces" },
    { id: "modules", href: "/supervision/modules" },
    { id: "maintenance", href: "/supervision/maintenance" },
    { id: "journaux", href: "/supervision/journaux" },
    { id: "voir-comme", href: "/supervision/voir-comme" },
    { id: "journal", href: "/journal" },
    { id: "systeme", href: "/systeme" },
    { id: "secrets", href: "/secrets" },
    { id: "audit", href: "/hote/audit" },
    { id: "retour", href: "/hote" },
  ];

  const libelle = (id: string): string => {
    const valeur = libelles[id];
    return (typeof valeur === "string" && valeur) || DEFAUT[id] || id;
  };
  const nomAccessible = $derived(
    typeof libelles.supervision === "string" && libelles.supervision
      ? libelles.supervision
      : "Supervision",
  );
</script>

<nav class="ui-nav" aria-label={nomAccessible}>
  {#each liens as lien (lien.id)}
    <a
      class="ui-nav-lien"
      href={lien.href}
      aria-current={actif === lien.id ? "page" : undefined}
    >
      {libelle(lien.id)}
    </a>
  {/each}
</nav>