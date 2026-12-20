<script lang="ts">
  import type { LibellesBlocs } from "./utils";

  let { contenu, libelles }: {
    contenu: Record<string, unknown>;
    libelles: LibellesBlocs;
  } = $props();

  const titre = $derived(
    typeof contenu.titre === "string" ? contenu.titre : libelles.defautFaqTitre,
  );
  const items = $derived(
    Array.isArray(contenu.items)
      ? contenu.items.filter(
          (item): item is { question: string; reponse: string } =>
            typeof item === "object" &&
            item !== null &&
            typeof (item as { question?: unknown }).question === "string" &&
            typeof (item as { reponse?: unknown }).reponse === "string",
        )
      : [],
  );
</script>

{#if items.length > 0}
  <section class="space-y-3">
    <h2 class="text-2xl font-semibold tracking-tight">{titre}</h2>
    <div class="space-y-2">
      {#each items as item (item.question)}
        <details class="rounded-2xl border border-bordure bg-surface p-4">
          <summary class="flex min-h-11 cursor-pointer items-center font-medium">
            {item.question}
          </summary>
          <p class="mt-2 whitespace-pre-line text-sm text-encre-douce">{item.reponse}</p>
        </details>
      {/each}
    </div>
  </section>
{/if}
