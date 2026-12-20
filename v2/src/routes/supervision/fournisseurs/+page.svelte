<script lang="ts">
  import { formaterDateHeure } from "@/lib/i18n/formater";
  import { formaterMessage as tf } from "@/lib/i18n/message";
  import NavSuperAdmin from "@/lib/components/nav-super-admin.svelte";
  import ConfirmationAction from "@/lib/components/ui/confirmation-action.svelte";
  import type { ActionData, PageData } from "./$types";

  let { data, form }: { data: PageData; form: ActionData } = $props();
  const langue = $derived(data.langue);

  const tNav = $derived(data.tNav);
  const t = $derived(data.t);

  function libelle(cle: string | null | undefined, repli: string): string {
    if (!cle) return repli;
    const valeur = (t as unknown as Record<string, unknown>)[cle];
    return typeof valeur === "string" ? valeur : repli;
  }

  function libelleAvec(
    cle: string | null | undefined,
    repli: string,
    params: Record<string, string | number | undefined>,
  ): string {
    if (!cle) return repli;
    const valeur = (t as unknown as Record<string, unknown>)[cle];
    return typeof valeur === "string" ? tf(valeur, params) : repli;
  }

  const messageAccueil = $derived(
    data.messageCle
      ? libelleAvec(data.messageCle, "", { ...data.messageParams })
      : "",
  );

  const noms = $derived(
    new Map(data.fiches.map((fiche) => [fiche.code, fiche.nom])),
  );
  const actifs = $derived(data.fiches.filter((fiche) => fiche.actif));

  function capacite(
    capacites: PageData["fiches"][number]["capacites"],
  ): { libelle: string; actif: boolean }[] {
    return [
      { libelle: t.capDisponibilites, actif: capacites.ecritureDisponibilites },
      { libelle: t.capTarifs, actif: capacites.ecritureTarifs },
      { libelle: t.capRestrictions, actif: capacites.ecritureRestrictions },
      { libelle: t.capReservations, actif: capacites.lectureReservations },
      { libelle: t.capWebhooks, actif: capacites.webhooks },
      { libelle: t.capMarqueBlanche, actif: capacites.marqueBlanche },
    ];
  }

  const CLES_MODE: Record<string, string> = {
    complet: "modeComplet",
    partiel: "modePartiel",
  };

  const CLES_STATUT: Record<string, string> = {
    ok: "statutSynchronise",
    partiel: "statutPartiel",
    inchange: "statutAJour",
    configuration_incomplete: "statutConfigurationIncomplete",
    lecture_seule: "statutLectureSeule",
    erreur: "statutErreur",
  };

  const CLES_SANTE: Record<string, string> = {
    ok: "santeAJour",
    partiel: "santePartiel",
    retard: "santeRetard",
    erreur: "santeErreur",
    jamais: "santeJamais",
  };

  const CLES_ALERTE: Record<string, string> = {
    disjoncteur: "alerteDisjoncteur",
    erreur: "alerteErreur",
    jamais: "alerteJamais",
    retard: "alerteRetard",
  };

  function modeLibelle(mode: string): string {
    if (mode === "complet") return t.modeComplet;
    if (mode === "partiel") return t.modePartiel;
    return t.modeLecture;
  }

  function modeClasse(mode: string): string {
    if (mode === "complet") return "ui-badge ui-badge--accent";
    if (mode === "partiel") return "ui-badge ui-badge--alerte";
    return "ui-badge";
  }

  function statutLibelle(statut: string): string {
    return libelle(CLES_STATUT[statut], statut);
  }

  function statutClasse(statut: string): string {
    if (statut === "ok" || statut === "inchange") {
      return "ui-badge ui-badge--accent";
    }
    if (statut === "erreur" || statut === "configuration_incomplete") {
      return "ui-badge ui-badge--alerte";
    }
    return "ui-badge";
  }

  function santeLibelle(etat: string): string {
    return libelle(CLES_SANTE[etat], etat);
  }

  function santeClasse(etat: string): string {
    if (etat === "ok") return "ui-badge ui-badge--accent";
    if (etat === "retard" || etat === "erreur") {
      return "ui-badge ui-badge--alerte";
    }
    return "ui-badge";
  }

  function ageLibelle(minutes: number | null): string {
    if (minutes === null) return "";
    if (minutes < 60) return `${minutes} min`;
    return `${Math.floor(minutes / 60)} h`;
  }

  const date = {
    format: (d: Date) => formaterDateHeure(d, langue, "short"),
  };
</script>

<svelte:head>
  <title>{t.titreMeta}</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-7xl space-y-8 px-6 py-10">
  <header class="space-y-4">
    <NavSuperAdmin actif="fournisseurs" libelles={data.tNav} />
    <div class="ui-entete space-y-2">
      <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">
        {t.surtitre}
      </p>
      <h1 class="text-3xl font-semibold tracking-tight">
        {t.titre}
      </h1>
      <p class="max-w-3xl text-encre-douce">
        {t.intro}
      </p>
    </div>
  </header>

  {#if messageAccueil}
    <p class="ui-alerte ui-alerte--ok" role="status">{messageAccueil}</p>
  {/if}
  {#if form?.message}
    <p
      class={form.ok ? "ui-alerte ui-alerte--ok" : "ui-alerte ui-alerte--danger"}
      role={form.ok ? "status" : "alert"}
    >
      {form.message}
    </p>
  {/if}

  {#if !data.ownerDisponible}
    <p role="alert" class="ui-alerte ui-alerte--danger">
      {t.ownerAbsentAvant} <code>MIGRATION_DATABASE_URL</code>
      {t.ownerAbsentApres}
    </p>
  {/if}

  {#if data.alertes.length > 0}
    <section
      class="ui-carte space-y-3 border-alerte"
      aria-labelledby="alertes-fournisseurs"
    >
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="alertes-fournisseurs" class="text-xl font-semibold">
          {t.centreNotifications}
        </h2>
        <span class="ui-badge ui-badge--alerte">
          {tf(t.alertes, { n: data.alertes.length })}
        </span>
      </div>
      <ul class="space-y-2">
        {#each data.alertes as alerte (alerte.id)}
          <li
            class="flex flex-wrap items-center gap-3 rounded-controle border border-bordure bg-surface p-3"
          >
            <span
              class={alerte.severite === "danger"
                ? "ui-badge ui-badge--alerte"
                : "ui-badge"}
            >
              {alerte.severite === "danger" ? t.severiteErreur : t.severiteRetard}
            </span>
            <div class="min-w-0 flex-1">
              <p class="text-sm font-medium">
                {alerte.logementNom} · {alerte.tenantNom}
              </p>
              <p class="text-xs text-encre-douce"
                >{libelleAvec(
                  alerte.messageCle ?? CLES_ALERTE[alerte.cle],
                  alerte.message,
                  alerte.parametres ?? {},
                )}</p
              >
            </div>
            <a
              class="ui-lien-action text-sm"
              href={`#logement-${alerte.logementId}`}
            >
              {t.voir}
            </a>
          </li>
        {/each}
      </ul>
    </section>
  {/if}

  <section class="ui-carte space-y-4">
    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <h2 class="text-xl font-semibold">{t.demandesTitre}</h2>
      <span class="text-sm text-encre-douce">
        {tf(t.demandesEnAttente, { n: data.demandes.length })}
      </span>
    </div>
    {#if !data.demandesOwnerDisponible}
      <p class="text-sm text-encre-douce">
        {t.demandesOwnerAbsente}
      </p>
    {:else if data.demandes.length === 0}
      <p class="text-sm text-encre-douce">
        {t.demandesVides}
      </p>
    {:else}
      <ul class="divide-y divide-bordure">
        {#each data.demandes as demande (demande.id)}
          <li class="flex flex-wrap items-start justify-between gap-3 py-3">
            <div>
              <p class="font-medium">
                {demande.tenantNom} · {demande.logementNom}
              </p>
              <p class="text-xs text-encre-faine">
                {tf(t.demandeResume, {
                  revision: demande.revision,
                  tentatives: demande.tentatives,
                  date: date.format(new Date(demande.updatedAt)),
                })}
              </p>
              {#if demande.derniereErreur}
                <p class="mt-1 max-w-xl text-xs text-encre-faine">
                  {demande.derniereErreur}
                </p>
              {/if}
            </div>
            <span class="ui-badge ui-badge--alerte">{t.enAttente}</span>
          </li>
        {/each}
      </ul>
      <form method="POST" action="?/rejouerDemandes">
        <button class="ui-bouton ui-bouton--secondaire" type="submit">
          {t.rejouer}
        </button>
      </form>
    {/if}
  </section>

  <section class="space-y-4">
    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <h2 class="text-xl font-semibold">{t.etape1}</h2>
      <span class="text-sm text-encre-douce">
        {tf(t.actifsSur, { actifs: actifs.length, total: data.fiches.length })}
      </span>
    </div>
    <div class="grid gap-4 lg:grid-cols-2">
      {#each data.fiches as fiche (fiche.code)}
        <article class="ui-carte space-y-4">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div class="flex flex-wrap items-center gap-2">
                <h3 class="text-lg font-semibold">{fiche.nom}</h3>
                <span class={modeClasse(fiche.mode)}>
                  {modeLibelle(fiche.mode)}
                </span>
                {#if fiche.actif}
                  <span class="ui-badge ui-badge--ok">{t.active}</span>
                {:else}
                  <span class="ui-badge">{t.desactive}</span>
                {/if}
              </div>
              <p class="mt-1 text-sm text-encre-douce"
                >{libelle(fiche.prixCle, fiche.prix)}</p
              >
            </div>
            <div class="flex flex-wrap gap-2">
              <form method="POST" action="?/tester">
                <input type="hidden" name="code" value={fiche.code} />
                <button
                  class="ui-bouton ui-bouton--secondaire"
                  type="submit"
                  disabled={!fiche.configure}
                  title={fiche.configure ? t.testerTitre : t.cleServeurAbsente}
                >
                  {t.tester}
                </button>
              </form>
              <form method="POST" action="?/activer">
                <input type="hidden" name="code" value={fiche.code} />
                <input
                  type="hidden"
                  name="actif"
                  value={fiche.actif ? "false" : "true"}
                />
                <button
                  class={fiche.actif
                    ? "ui-bouton ui-bouton--fantome"
                    : "ui-bouton"}
                  type="submit"
                  disabled={!data.ownerDisponible}
                >
                  {fiche.actif ? t.desactiver : t.activer}
                </button>
              </form>
            </div>
          </div>

          <div class="flex flex-wrap gap-2">
            {#each capacite(fiche.capacites) as cap (cap.libelle)}
              <span class={cap.actif ? "ui-badge ui-badge--accent" : "ui-badge"}>
                {cap.libelle}
              </span>
            {/each}
          </div>

          <dl class="grid gap-2 text-sm sm:grid-cols-2">
            <div>
              <dt class="text-xs uppercase tracking-wide text-encre-faine">
                {t.configurationServeur}
              </dt>
              <dd class={fiche.configure ? "text-encre" : "text-encre-faine"}>
                {fiche.configure ? t.clePresente : t.cleAbsente}
              </dd>
            </div>
            <div>
              <dt class="text-xs uppercase tracking-wide text-encre-faine">
                {t.webhook}
              </dt>
              <dd class={fiche.webhookConfigure ? "text-encre" : "text-encre-faine"}>
                {fiche.webhookConfigure ? t.secretPresent : t.secretAbsent}
              </dd>
            </div>
            <div>
              <dt class="text-xs uppercase tracking-wide text-encre-faine">
                {t.logementsAffectes}
              </dt>
              <dd class="tabular-nums">{fiche.affectations}</dd>
            </div>
          </dl>

          <div class="grid gap-4 text-sm md:grid-cols-2">
            <div>
              <p class="font-medium">{t.pointsForts}</p>
              <ul class="mt-1 list-disc space-y-1 ps-5 text-encre-douce">
                {#each fiche.pointsForts as point, index (point)}
                  <li>{libelle(fiche.pointsFortsCles[index], point)}</li>
                {/each}
              </ul>
            </div>
            <div>
              <p class="font-medium">{t.limites}</p>
              <ul class="mt-1 list-disc space-y-1 ps-5 text-encre-douce">
                {#each fiche.limites as limite, index (limite)}
                  <li>{libelle(fiche.limitesCles[index], limite)}</li>
                {/each}
              </ul>
            </div>
          </div>

          <div class="flex flex-wrap gap-3 text-sm">
            <a class="ui-lien-action" href={fiche.site} target="_blank" rel="noreferrer">
              {t.site}
            </a>
            <a
              class="ui-lien-action"
              href={fiche.documentation}
              target="_blank"
              rel="noreferrer"
            >
              {t.documentationApi}
            </a>
            {#if fiche.aVerifier}
              <span class="text-encre-faine">{t.aAuditer}</span>
            {/if}
          </div>
        </article>
      {/each}
    </div>
  </section>

  <section class="space-y-4">
    <div>
      <h2 class="text-xl font-semibold">{t.etape2}</h2>
      <p class="text-sm text-encre-douce">
        {t.etape2Intro}
      </p>
    </div>

    {#if data.logements.length === 0}
      <p role="status" class="ui-alerte ui-alerte--alerte">
        {t.aucunLogement}
      </p>
    {:else}
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <div role="region" tabindex="0" aria-label={tNav.tableauDefilant}  class="overflow-x-auto rounded-carte border border-bordure bg-surface">
        <table class="w-full min-w-[1100px] text-start text-sm">
          <thead class="border-b border-bordure text-xs uppercase tracking-wide text-encre-faine">
            <tr>
              <th class="p-4">{t.colEspaceLogement}</th>
              <th class="p-4">{t.colFournisseur}</th>
              <th class="p-4">{t.colIdentifiants}</th>
              <th class="p-4">{t.colDernierEtat}</th>
              <th class="p-4"></th>
            </tr>
          </thead>
          <tbody>
            {#each data.logements as logement (logement.logementId)}
              <tr
                id={`logement-${logement.logementId}`}
                class="scroll-mt-24 border-b border-bordure align-top last:border-0"
              >
                <td class="p-4">
                  <span class="font-medium">{logement.logementNom}</span>
                  <br />
                  <span class="text-xs text-encre-faine">
                    {logement.tenantNom} · {logement.logementCode}
                  </span>
                </td>
                <td class="p-4">
                  <form method="POST" action="?/affecter" class="space-y-2">
                    <input
                      type="hidden"
                      name="tenantId"
                      value={logement.tenantId}
                    />
                    <input
                      type="hidden"
                      name="logementId"
                      value={logement.logementId}
                    />
                    <select
                      class="ui-champ"
                      name="fournisseurCode"
                      aria-label={tf(t.fournisseurAria, {
                        nom: logement.logementNom,
                      })}
                    >
                      <option value="">{t.choisir}</option>
                      {#each actifs as fiche (fiche.code)}
                        <option
                          value={fiche.code}
                          selected={logement.fournisseurCode === fiche.code}
                        >
                          {fiche.nom}
                        </option>
                      {/each}
                    </select>
                    {#if actifs.length === 0}
                      <p class="text-xs text-encre-faine">
                        {t.activerDabord}
                      </p>
                    {/if}
                    <div class="grid gap-2 sm:grid-cols-3">
                      <input
                        class="ui-champ"
                        name="externalPropertyId"
                        value={logement.externalPropertyId ?? ""}
                        placeholder={t.placeholderProperty}
                        aria-label={t.ariaProperty}
                      />
                      <input
                        class="ui-champ"
                        name="externalRoomTypeId"
                        value={logement.externalRoomTypeId ?? ""}
                        placeholder={t.placeholderRoomType}
                        aria-label={t.ariaRoomType}
                      />
                      <input
                        class="ui-champ"
                        name="externalRatePlanId"
                        value={logement.externalRatePlanId ?? ""}
                        placeholder={t.placeholderRatePlan}
                        aria-label={t.ariaRatePlan}
                      />
                    </div>
                    <button
                      class="ui-bouton ui-bouton--secondaire"
                      type="submit"
                    >
                      {t.affecter}
                    </button>
                  </form>
                </td>
                <td class="p-4">
                  {#if logement.fournisseurCode}
                    <span class="ui-badge ui-badge--accent">
                      {noms.get(logement.fournisseurCode) ??
                        logement.fournisseurCode}
                    </span>
                    {#if !logement.actif}
                      {#if logement.disjoncteurOuvertLe}
                        <span class="ms-2 ui-badge ui-badge--alerte">
                          {t.pauseAuto}
                        </span>
                      {:else}
                        <span class="ms-2 ui-badge">{t.suspendu}</span>
                      {/if}
                    {/if}
                    <p class="mt-2 text-xs text-encre-faine">
                      property: {logement.externalPropertyId ?? "—"}<br />
                      room: {logement.externalRoomTypeId ?? "—"}<br />
                      rate plan: {logement.externalRatePlanId ?? "—"}
                    </p>
                  {:else}
                    <span class="text-encre-faine">{t.nonAffecte}</span>
                  {/if}
                </td>
                <td class="p-4">
                  {#if logement.derniereSync}
                    {date.format(new Date(logement.derniereSync))}
                  {:else}
                    <span class="text-encre-faine">{t.jamaisSynchronise}</span>
                  {/if}
                  {#if logement.dernierStatut}
                    <br />
                    <span class={statutClasse(logement.dernierStatut)}>
                      {statutLibelle(logement.dernierStatut)}
                    </span>
                  {/if}
                  {#if logement.sante}
                    <span class="ms-2 {santeClasse(logement.sante.etat)}">
                      {santeLibelle(logement.sante.etat)}
                    </span>
                    {#if logement.sante.ageMinutes !== null}
                      <span class="ms-2 text-xs text-encre-faine">
                        {tf(t.ageIlYA, {
                          valeur: ageLibelle(logement.sante.ageMinutes),
                        })}
                      </span>
                    {/if}
                  {/if}
                  {#if logement.dernierMessage}
                    <p class="mt-1 max-w-xs text-xs text-encre-faine">
                      {logement.dernierMessage}
                    </p>
                  {/if}
                  {#if logement.disjoncteurOuvertLe}
                    <p class="mt-1 max-w-xs text-xs text-encre-faine">
                      {tf(t.disjoncteurTexte, {
                        date: date.format(new Date(logement.disjoncteurOuvertLe)),
                        echecs: logement.echecsConsecutifs ?? 0,
                      })}
                    </p>
                  {/if}
                </td>
                <td class="p-4">
                  {#if logement.fournisseurCode}
                    <div class="flex flex-wrap gap-2">
                      <form
                        method="POST"
                        action="?/synchroniser"
                        onsubmit={(event) => {
                          if (!confirm(t.confirmationSync)) {
                            event.preventDefault();
                          }
                        }}
                      >
                        <input
                          type="hidden"
                          name="tenantId"
                          value={logement.tenantId}
                        />
                        <input
                          type="hidden"
                          name="logementId"
                          value={logement.logementId}
                        />
                        <button
                          class="ui-bouton ui-bouton--secondaire"
                          type="submit"
                        >
                          {t.synchroniser}
                        </button>
                      </form>
                      <form method="POST" action="?/basculer">
                        <input
                          type="hidden"
                          name="tenantId"
                          value={logement.tenantId}
                        />
                        <input
                          type="hidden"
                          name="logementId"
                          value={logement.logementId}
                        />
                        <input
                          type="hidden"
                          name="actif"
                          value={logement.actif ? "false" : "true"}
                        />
                        <button
                          class="ui-bouton ui-bouton--fantome"
                          type="submit"
                        >
                          {logement.actif ? t.suspendre : t.reprendre}
                        </button>
                      </form>
                      <ConfirmationAction
                        langue={null}
                        action="retirer"
                        cible={`${logement.tenantId}:${logement.logementId}`}
                        libelle={t.retirer}
                        champs={{
                          tenantId: logement.tenantId,
                          logementId: logement.logementId,
                        }}
                        classe="ui-bouton ui-bouton--fantome"
                      />
                    </div>
                  {/if}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  </section>

  <section class="space-y-4">
    <div>
      <h2 class="text-xl font-semibold">{t.etape3}</h2>
      <p class="text-sm text-encre-douce">
        {t.etape3Intro}
      </p>
    </div>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div role="region" tabindex="0" aria-label={tNav.tableauDefilant}  class="overflow-x-auto rounded-carte border border-bordure bg-surface">
      <table class="w-full min-w-[760px] text-start text-sm">
        <thead class="border-b border-bordure text-xs uppercase tracking-wide text-encre-faine">
          <tr>
            <th class="p-4">{t.colLogements}</th>
            <th class="p-4">{t.colConseille}</th>
            <th class="p-4">{t.colAlternative}</th>
            <th class="p-4">{t.colPourquoi}</th>
          </tr>
        </thead>
        <tbody>
          {#each data.recommandations as entree (`${entree.min}-${entree.max}`)}
            <tr class="border-b border-bordure last:border-0">
              <td class="p-4 font-medium">
                {entree.min}–{entree.max ?? "∞"}
              </td>
              <td class="p-4">{entree.principalNom}</td>
              <td class="p-4">{entree.alternativeNom ?? "—"}</td>
              <td class="p-4 text-encre-douce"
                >{libelle(entree.motifCle, entree.motif)}</td
              >
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    <p class="text-xs text-encre-faine">
      {t.prixPiedPage}
    </p>
  </section>
</main>
