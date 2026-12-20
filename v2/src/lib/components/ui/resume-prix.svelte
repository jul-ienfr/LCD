<script lang="ts">
  import { formaterNombreAvecOptions } from "@/lib/i18n/formater";
  import { formaterMessage as tf } from "@/lib/i18n/message";
  /**
   * Récapitulatif de prix (T021).
   *
   * HTML d'abord : une liste de définitions (`<dl>`) lisible sans CSS et sans
   * JavaScript. Les montants sont formatés **côté serveur** avec
   * `Intl.NumberFormat` (devise et séparateurs de la langue), à partir de
   * centimes entiers — jamais de flottant, jamais de calcul dans le navigateur.
   *
   * Les étiquettes viennent du catalogue invité, résolu côté serveur et passées
   * par la page (`libelles`, section `composants`) : aucun catalogue n'est
   * importé ici et aucune table de langues locale n'existe plus (spec 010).
   */
  import type { LanguePublique } from "@/domain/page-publique";

  /** Étiquettes de la section `composants` (messages ICU pour les pluriels). */
  type LibellesResumePrix = {
    resumePrixNuits: string;
    resumePrixVoyageurs: string;
    resumePrixPrixNuit: string;
    resumePrixTaxe: string;
    resumePrixTotal: string;
    resumePrixInclus: string;
    resumePrixDevis: string;
  };

  let {
    nuits,
    voyageurs,
    prixNuitCentimes,
    totalCentimes,
    taxeCentimes,
    inclusions = [],
    devise = "EUR",
    langue = "fr",
    libelles,
  }: {
    /** Nombre de nuits du séjour. */
    nuits: number;
    /** Nombre de voyageurs. */
    voyageurs: number;
    /** Prix d'une nuit, en centimes. */
    prixNuitCentimes: number;
    /** Total du séjour, en centimes. */
    totalCentimes: number;
    /** Taxe de séjour, en centimes ; ligne masquée si absente. */
    taxeCentimes?: number | null;
    /** Prestations comprises, déjà traduites par l'appelant. */
    inclusions?: string[];
    /** Code ISO 4217 de la devise. */
    devise?: string;
    langue?: LanguePublique;
    /** Étiquettes traduites (section `composants` du catalogue invité). */
    libelles: LibellesResumePrix;
  } = $props();

  const libelleNuits = $derived(
    tf(libelles.resumePrixNuits, { n: nuits }, langue),
  );
  const libelleVoyageurs = $derived(
    tf(libelles.resumePrixVoyageurs, { n: voyageurs }, langue),
  );

  /** Formateur tolérant : replie sur un nombre simple si la devise est invalide. */
  const format = (centimes: number) => {
    try {
      return formaterNombreAvecOptions(Math.round(centimes) / 100, langue, {
        style: "currency",
        currency: devise,
        maximumFractionDigits: 2,
      });
    } catch {
      return formaterNombreAvecOptions(Math.round(centimes) / 100, langue, {
        maximumFractionDigits: 2,
      });
    }
  };
  const aTaxe = $derived(taxeCentimes !== undefined && taxeCentimes !== null);
</script>

<div class="space-y-4" lang={langue} data-resume-prix>
  <dl class="grid gap-2 text-sm">
    <div class="flex items-baseline justify-between gap-4">
      <dt class="text-encre-douce">{libelleNuits}</dt>
      <dd class="font-semibold tabular-nums">{nuits}</dd>
    </div>
    <div class="flex items-baseline justify-between gap-4">
      <dt class="text-encre-douce">{libelleVoyageurs}</dt>
      <dd class="font-semibold tabular-nums">{voyageurs}</dd>
    </div>
    <div class="flex items-baseline justify-between gap-4">
      <dt class="text-encre-douce">{libelles.resumePrixPrixNuit}</dt>
      <dd class="font-semibold tabular-nums">{format(prixNuitCentimes)}</dd>
    </div>
    {#if aTaxe}
      <div class="flex items-baseline justify-between gap-4">
        <dt class="text-encre-douce">{libelles.resumePrixTaxe}</dt>
        <dd class="font-semibold tabular-nums">{format(taxeCentimes ?? 0)}</dd>
      </div>
    {/if}
    <div
      class="flex items-baseline justify-between gap-4 border-t border-bordure pt-2"
    >
      <dt class="font-semibold">{libelles.resumePrixTotal}</dt>
      <dd class="text-lg font-bold tabular-nums">{format(totalCentimes)}</dd>
    </div>
  </dl>

  <p class="text-xs text-encre-faine">{libelles.resumePrixDevis}</p>

  {#if inclusions.length > 0}
    <div class="space-y-2">
      <p class="text-xs font-bold uppercase tracking-widest text-encre-faine">
        {libelles.resumePrixInclus}
      </p>
      <ul class="space-y-1 text-sm text-encre-douce" role="list">
        {#each inclusions as inclusion, index (index)}
          <li class="flex items-start gap-2">
            <span class="text-accent" aria-hidden="true">✓</span>
            <span>{inclusion}</span>
          </li>
        {/each}
      </ul>
    </div>
  {/if}
</div>
