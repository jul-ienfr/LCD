<script lang="ts">
  import { page } from "$app/state";
  import ErreurSurface from "@/lib/components/erreur-surface.svelte";

  const t = $derived(page.data.tErreurs);
</script>

<ErreurSurface
  surface={t?.surfaceSupervision}
  accueil="/supervision"
  accueilLibelle={t?.retourSupervision}
/>
