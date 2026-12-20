
  <script lang="ts">
  import { formaterMessage as tf } from "@/lib/i18n/message";
  import ConfirmationAction from "@/lib/components/ui/confirmation-action.svelte";
  import type { ActionData, PageData } from "./$types";

  let { data, form }: { data: PageData; form: ActionData } = $props();
  const t = $derived(data.t);

  const MESSAGES: Record<string, string> = $derived({
    portee: t.okPortee,
    droit: t.okDroit,
    retrait: t.okRetrait,
    groupe: t.okGroupe,
    groupeSupprime: t.okGroupeSupprime,
  });
</script>

<svelte:head>
  <title>{t.titrePage}</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-5xl space-y-10 px-6 py-12">
  <header class="flex flex-wrap items-end justify-between gap-4">
    <div class="space-y-2">
      <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">{t.surtitre}</p>
      <h1 class="text-3xl font-semibold tracking-tight">{t.titre}</h1>
      <p class="max-w-3xl text-encre-douce">{t.description}</p>
    </div>
    <a class="ui-lien-action text-sm" href="/hote/utilisateurs">{t.retour}</a>
  </header>

  {#if data.ok}<p role="status" class="ui-alerte ui-alerte--succes">{MESSAGES[data.ok] ?? t.okGroupe}</p>{/if}
  {#if form?.message}<p role="alert" class="ui-alerte ui-alerte--danger">{form.message}</p>{/if}
  {#if data.erreur}<p role="alert" class="ui-alerte ui-alerte--danger">{data.erreur === "groupe" ? t.erreurGroupe : t.erreurInattendue}</p>{/if}

  <p class="rounded-controle border border-encre-faine/20 bg-encre-faine/5 p-3 text-sm text-encre-douce">{t.adminNote}</p>

  <section class="space-y-4" aria-labelledby="titre-comptes">
    <h2 id="titre-comptes" class="text-xl font-semibold">{t.utilisateurs}</h2>
    {#if data.comptes.length === 0}
      <p class="ui-carte border-dashed text-encre-douce">{t.aucunePortee}</p>
    {:else}
      <ul class="space-y-4">
        {#each data.comptes as compte (compte.id)}
          <li class="ui-carte space-y-4">
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div class="space-y-1">
                <p class="font-medium">{compte.nom}</p>
                <p class="break-all text-sm text-encre-douce">{compte.email}</p>
                <p class="text-xs text-encre-faine">
                  {compte.role}
                  ·
                  {compte.portee === "tenant" ? t.toutLeParc : t.restreinte}
                </p>
              </div>
              {#if compte.porteeForcee}
                <p class="text-xs text-alerte">{t.porteeForcee}</p>
              {/if}
            </div>

            {#if compte.portee === "tenant"}
              <p class="text-sm text-encre-douce">{t.porteeAide}</p>
            {:else}
              <p class="text-sm text-encre-douce">{t.porteeAide}</p>
              <div>
                <h3 class="text-sm font-semibold">{t.droitsDirects}</h3>
                <p class="text-xs text-encre-faine">{t.droitsDirectsAide}</p>
                {#if compte.droits.length === 0}
                  <p class="mt-2 text-sm text-encre-douce">{t.aucunDroit}</p>
                {:else}
                  <ul class="mt-2 space-y-1 text-sm">
                    {#each compte.droits as droit (droit.logementId)}
                      <li class="flex flex-wrap items-center gap-2">
                        <span>{droit.logement}</span>
                        <span class="ui-etiquette">{droit.niveau === "gestion" ? t.gestion : t.lecture}</span>
                        <ConfirmationAction
                          langue={data.langue}
                          action="retirer"
                          cible={`${compte.id}:${droit.logementId}`}
                          libelle={t.retirer}
                          champs={{ userId: compte.id, logementId: droit.logementId }}
                        />
                      </li>
                    {/each}
                  </ul>
                {/if}
                {#if compte.viaGroupes.length > 0}
                  <ul class="mt-2 space-y-1 text-xs text-encre-faine">
                    {#each compte.viaGroupes as droit (`${droit.groupe}-${droit.logementId}`)}
                      <li>{droit.logement} — {tf(t.viaGroupe, { groupe: droit.groupe }, data.langue)}</li>
                    {/each}
                  </ul>
                {/if}
                <form method="POST" action="?/attribuer" class="mt-3 flex flex-wrap items-end gap-2">
                  <input type="hidden" name="userId" value={compte.id} />
                  <label class="ui-champ-groupe">
                    <span class="ui-label">{t.logement}</span>
                    <select class="ui-champ" name="logementId" required>
                      {#each data.logements as logement (logement.id)}
                        <option value={logement.id}>{logement.nom} ({logement.code})</option>
                      {/each}
                    </select>
                  </label>
                  <label class="ui-champ-groupe">
                    <span class="ui-label">{t.niveau}</span>
                    <select class="ui-champ" name="niveau">
                      <option value="gestion">{t.gestion}</option>
                      <option value="lecture">{t.lecture}</option>
                    </select>
                  </label>
                  <button class="ui-bouton ui-bouton--secondaire ui-bouton--petit" type="submit">{t.ajouter}</button>
                </form>
              </div>
            {/if}

            <form method="POST" action="?/portee" class="flex flex-wrap items-end gap-2">
              <input type="hidden" name="userId" value={compte.id} />
              <label class="ui-champ-groupe">
                <span class="ui-label">{t.portee}</span>
                <select class="ui-champ" name="portee" disabled={compte.role === "admin" || compte.role === "super_admin"}>
                  <option value="tenant" selected={compte.portee === "tenant"}>{t.toutLeParc}</option>
                  <option value="restreinte" selected={compte.portee === "restreinte"}>{t.restreinte}</option>
                </select>
              </label>
              {#if compte.role !== "admin" && compte.role !== "super_admin"}
                <button class="ui-bouton ui-bouton--secondaire ui-bouton--petit" type="submit">{t.enregistrerPortee}</button>
              {/if}
            </form>
          </li>
        {/each}
      </ul>
    {/if}
  </section>

  <section class="space-y-4" aria-labelledby="titre-groupes">
    <h2 id="titre-groupes" class="text-xl font-semibold">{t.groupesTitre}</h2>
    <p class="text-sm text-encre-douce">{t.groupesAide}</p>

    <section class="ui-carte space-y-3">
      <h3 class="font-semibold">{t.creerGroupe}</h3>
      <form method="POST" action="?/creerGroupe" class="grid gap-3 sm:grid-cols-2">
        <label class="ui-champ-groupe">
          <span class="ui-label">{t.nomGroupe}</span>
          <input class="ui-champ" name="nom" minlength="2" maxlength="80" required />
        </label>
        <label class="ui-champ-groupe">
          <span class="ui-label">{t.descriptionGroupe}</span>
          <input class="ui-champ" name="description" maxlength="300" />
        </label>
        <div class="sm:col-span-2"><button class="ui-bouton ui-bouton--primaire" type="submit">{t.creerGroupe}</button></div>
      </form>
    </section>

    {#if data.groupes.length === 0}
      <p class="ui-carte border-dashed text-encre-douce">{t.aucunGroupe}</p>
    {:else}
      <ul class="space-y-4">
        {#each data.groupes as groupe (groupe.id)}
          <li class="ui-carte space-y-4">
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p class="font-medium">{groupe.nom}</p>
                {#if groupe.description}<p class="text-sm text-encre-douce">{groupe.description}</p>{/if}
                <p class="text-xs text-encre-faine">{tf(t.membres, { nombre: groupe.membres.length }, data.langue)} · {tf(t.logementsDroits, { nombre: groupe.logements.length }, data.langue)} · {groupe.actif ? t.actif : t.inactif}</p>
              </div>
              <ConfirmationAction
                langue={data.langue}
                action="supprimerGroupe"
                cible={groupe.id}
                libelle={t.supprimerGroupe}
                champs={{ groupeId: groupe.id }}
              />
            </div>

            <div class="grid gap-4 sm:grid-cols-2">
              <div>
                <h4 class="text-sm font-semibold">{tf(t.membres, { nombre: groupe.membres.length }, data.langue)}</h4>
                <ul class="mt-2 space-y-1 text-sm">
                  {#each groupe.membres as membre (membre.id)}
                    <li class="flex flex-wrap items-center gap-2">
                      <span>{membre.nom}</span>
                      <ConfirmationAction
                        langue={data.langue}
                        action="membre"
                        jeton="membre"
                        cible={`${groupe.id}:${membre.id}`}
                        libelle={t.retirer}
                        champs={{ groupeId: groupe.id, userId: membre.id, ajouter: "non" }}
                      />
                    </li>
                  {/each}
                </ul>
                <form method="POST" action="?/membre" class="mt-3 flex flex-wrap items-end gap-2">
                  <input type="hidden" name="groupeId" value={groupe.id} />
                  <input type="hidden" name="ajouter" value="oui" />
                  <label class="ui-champ-groupe flex-1">
                    <span class="ui-label">{t.ajouterMembre}</span>
                    <select class="ui-champ" name="userId" required>
                      {#each data.comptes as compte (compte.id)}
                        <option value={compte.id}>{compte.nom} ({compte.email})</option>
                      {/each}
                    </select>
                  </label>
                  <button class="ui-bouton ui-bouton--secondaire ui-bouton--petit" type="submit">{t.ajouter}</button>
                </form>
              </div>

              <div>
                <h4 class="text-sm font-semibold">{tf(t.logementsDroits, { nombre: groupe.logements.length }, data.langue)}</h4>
                <ul class="mt-2 space-y-1 text-sm">
                  {#each groupe.logements as droit (droit.logementId)}
                    <li class="flex flex-wrap items-center gap-2">
                      <span>{droit.nom}</span>
                      <span class="ui-etiquette">{droit.niveau === "gestion" ? t.gestion : t.lecture}</span>
                      <ConfirmationAction
                        langue={data.langue}
                        action="droitGroupe"
                        jeton="droitGroupe"
                        cible={`${groupe.id}:${droit.logementId}`}
                        libelle={t.retirer}
                        champs={{ groupeId: groupe.id, logementId: droit.logementId, ajouter: "non" }}
                      />
                    </li>
                  {/each}
                </ul>
                <form method="POST" action="?/droitGroupe" class="mt-3 flex flex-wrap items-end gap-2">
                  <input type="hidden" name="groupeId" value={groupe.id} />
                  <input type="hidden" name="ajouter" value="oui" />
                  <label class="ui-champ-groupe">
                    <span class="ui-label">{t.logement}</span>
                    <select class="ui-champ" name="logementId" required>
                      {#each data.logements as logement (logement.id)}
                        <option value={logement.id}>{logement.nom} ({logement.code})</option>
                      {/each}
                    </select>
                  </label>
                  <label class="ui-champ-groupe">
                    <span class="ui-label">{t.niveau}</span>
                    <select class="ui-champ" name="niveau">
                      <option value="gestion">{t.gestion}</option>
                      <option value="lecture">{t.lecture}</option>
                    </select>
                  </label>
                  <button class="ui-bouton ui-bouton--secondaire ui-bouton--petit" type="submit">{t.ajouter}</button>
                </form>
              </div>
            </div>

            <form method="POST" action="?/modifierGroupe" class="flex flex-wrap items-end gap-2">
              <input type="hidden" name="groupeId" value={groupe.id} />
              <label class="ui-champ-groupe">
                <span class="ui-label">{t.nomGroupe}</span>
                <input class="ui-champ" name="nom" value={groupe.nom} minlength="2" maxlength="80" required />
              </label>
              <label class="ui-champ-groupe">
                <span class="ui-label">{t.descriptionGroupe}</span>
                <input class="ui-champ" name="description" value={groupe.description ?? ""} maxlength="300" />
              </label>
              <label class="ui-champ-groupe">
                <span class="ui-label">{groupe.actif ? t.actif : t.inactif}</span>
                <select class="ui-champ" name="actif">
                  <option value="oui" selected={groupe.actif}>{t.actif}</option>
                  <option value="non" selected={!groupe.actif}>{t.inactif}</option>
                </select>
              </label>
              <button class="ui-bouton ui-bouton--secondaire ui-bouton--petit" type="submit">{t.enregistrer}</button>
            </form>
          </li>
        {/each}
      </ul>
    {/if}
  </section>
</main>
