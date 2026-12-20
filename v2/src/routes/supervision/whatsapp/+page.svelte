<script lang="ts">
  import { formaterMessage as tf } from "@/lib/i18n/message";
  import type { ActionData, PageData } from "./$types";

  let { data, form }: { data: PageData; form: ActionData } = $props();
  const t = $derived(data.t);
</script>

<svelte:head>
  <title>{t.titreMeta}</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-5xl space-y-8 px-6 py-12">
  <header class="space-y-2">
    <nav class="text-sm">
      <a class="ui-lien-action" href="/supervision">{t.retour}</a>
    </nav>
    <h1 class="text-3xl font-semibold tracking-tight">{t.titre}</h1>
    <p class="text-encre-douce">
      {t.intro}
    </p>
  </header>

  {#if form && "ok" in form && form.ok}
    <p class="ui-alerte ui-alerte--succes" role="status">{t.enregistree}</p>
  {/if}
  {#if form && "erreur" in form && form.erreur}
    <p class="ui-alerte ui-alerte--danger" role="alert">{form.erreur}</p>
  {/if}

  <div class="overflow-x-auto rounded-2xl border border-bordure">
    <table class="ui-tableau min-w-[720px]">
      <thead>
        <tr>
          <th>{t.colEspace}</th>
          <th>{t.colPhoneId}</th>
          <th>{t.colReception}</th>
          <th class="text-end">{t.colEnregistrer}</th>
        </tr>
      </thead>
      <tbody>
        {#each data.espaces as espace (espace.id)}
          <tr>
            <td>
              <p class="font-medium">{espace.nom}</p>
              <p class="font-mono text-xs text-encre-faine">{espace.slug}</p>
            </td>
            <td colspan="3">
              <form method="POST" action="?/enregistrer" class="flex flex-wrap items-center gap-3">
                <input type="hidden" name="tenantId" value={espace.id} />
                <input
                  class="ui-champ max-w-xs"
                  type="text"
                  name="phoneNumberId"
                  value={espace.phoneNumberId}
                  placeholder="123456789012345"
                  aria-label={tf(t.phoneAria, { nom: espace.nom })}
                />
                <label class="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="actif" checked={espace.actif} />
                  {t.receptionActive}
                </label>
                <button class="ui-bouton ui-bouton--secondaire ui-bouton--petit" type="submit">
                  {t.enregistrer}
                </button>
              </form>
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>

  <p class="text-sm text-encre-faine">
    {t.webhookTexte}
  </p>
</main>
