<script lang="ts">
  import type { BlocSite } from "@/domain/page-publique";
  import type { AvisPublieSite, LibellesBlocs } from "./utils";
  import BlocAvis from "./BlocAvis.svelte";
  import BlocCarte from "./BlocCarte.svelte";
  import BlocCta from "./BlocCta.svelte";
  import BlocDescription from "./BlocDescription.svelte";
  import BlocEquipements from "./BlocEquipements.svelte";
  import BlocFaq from "./BlocFaq.svelte";
  import BlocGalerie from "./BlocGalerie.svelte";
  import BlocHero from "./BlocHero.svelte";

  let {
    bloc,
    avisPublies = [],
    libelles,
  }: {
    bloc: BlocSite;
    avisPublies?: readonly AvisPublieSite[];
    libelles: LibellesBlocs;
  } = $props();
</script>

{#if bloc.type === "hero"}
  <BlocHero contenu={bloc.contenu} {libelles} />
{:else if bloc.type === "galerie"}
  <BlocGalerie contenu={bloc.contenu} />
{:else if bloc.type === "description"}
  <BlocDescription contenu={bloc.contenu} />
{:else if bloc.type === "equipements"}
  <BlocEquipements contenu={bloc.contenu} {libelles} />
{:else if bloc.type === "carte"}
  <BlocCarte contenu={bloc.contenu} {libelles} />
{:else if bloc.type === "avis"}
  <BlocAvis contenu={bloc.contenu} {avisPublies} {libelles} />
{:else if bloc.type === "faq"}
  <BlocFaq contenu={bloc.contenu} {libelles} />
{:else if bloc.type === "cta"}
  <BlocCta contenu={bloc.contenu} {libelles} />
{/if}
