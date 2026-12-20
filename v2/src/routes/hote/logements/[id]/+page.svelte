
  <script lang="ts">
  import { formaterMessage as tf } from "@/lib/i18n/message";
  import { formaterDateHeure } from "@/lib/i18n/formater";
    import WifiPartage from "@/lib/components/ui/wifi-partage.svelte";
  import type { ActionData, PageData } from "./$types";

  let { data, form }: { data: PageData; form: ActionData } = $props();
  const t = $derived(data.t);
  const saisieEnregistrement = $derived(
    form?.action === "enregistrement"
      ? {
          numero:
            (form as { numeroEnregistrement?: string }).numeroEnregistrement ??
            data.logement.numeroEnregistrement,
          obligatoire: Boolean(
            (form as { enregistrementObligatoire?: boolean })
              .enregistrementObligatoire,
          ),
        }
      : {
          numero: data.logement.numeroEnregistrement,
          obligatoire: data.logement.enregistrementObligatoire,
        },
  );
</script>

<svelte:head>
  <title>{tf(t.gTitrePage, { nom: data.logement.nom }, data.langue)}</title>
</svelte:head>

<main id="contenu" class="mx-auto max-w-2xl space-y-8 px-6 py-12">
  <header class="flex flex-wrap items-end justify-between gap-4">
    <div class="space-y-2">
      <p class="text-sm font-medium uppercase tracking-widest text-encre-faine">
        {tf(t.gSurtitre, { code: data.logement.code }, data.langue)}
      </p>
      <h1 class="text-3xl font-semibold tracking-tight">{tf(t.gTitre, { nom: data.logement.nom }, data.langue)}</h1>
      <p class="text-encre-douce">{t.gDescription}</p>
    </div>
    <a class="ui-lien-action text-sm" href="/hote/logements">{t.gRetour}</a>
  </header>

  <section class="ui-carte">
    <form method="POST" action="?/guide" class="space-y-4">
      <input type="hidden" name="logementId" value={data.logement.id} />

      <div class="grid gap-4 sm:grid-cols-2">
        <label class="ui-champ-groupe">
          <span class="ui-label">{t.gCheckin}</span>
          <input
            class="ui-champ"
            name="checkinHeure"
            defaultValue={data.logement.checkinHeure}
            placeholder="15:00"
            inputmode="numeric"
            pattern="([01][0-9]|2[0-3]):[0-5][0-9]"
          />
        </label>
        <label class="ui-champ-groupe">
          <span class="ui-label">{t.gUrgence}</span>
          <input
            class="ui-champ"
            name="urgenceTel"
            defaultValue={data.logement.urgenceTel}
            type="tel"
          />
        </label>
        <label class="ui-champ-groupe">
          <span class="ui-label">{t.gWifiReseau}</span>
          <input class="ui-champ" name="wifiSsid" defaultValue={data.logement.wifiSsid} />
        </label>
        <label class="ui-champ-groupe">
          <span class="ui-label">{t.gWifiMdp}</span>
          <input
            class="ui-champ"
            name="wifiPassword"
            defaultValue={data.logement.wifiPassword}
          />
        </label>
      </div>

      {#if data.logement.wifiSsid && data.logement.wifiPassword}
        <WifiPartage
          ssid={data.logement.wifiSsid}
          qrUrl={data.logement.wifiQrUrl}
          profilUrl={data.logement.wifiProfilUrl}
          titre={t.lgPartagerWifi}
          conseil={t.lgQrConseil}
          iphone={t.lgQrIphone}
          android={t.lgQrAndroid}
        />
      {/if}

      <label class="ui-champ-groupe">
        <span class="ui-label">{t.gConsignes}</span>
        <textarea
          class="ui-champ min-h-24"
          name="checkinInstructions"
          defaultValue={data.logement.checkinInstructions}
        ></textarea>
      </label>

      <label class="ui-champ-groupe">
        <span class="ui-label">{t.gRegles}</span>
        <textarea class="ui-champ min-h-24" name="regles" defaultValue={data.logement.regles}></textarea>
      </label>

      <label class="ui-champ-groupe">
        <span class="ui-label">{t.gGuide}</span>
        <textarea class="ui-champ min-h-32" name="guideTexte" defaultValue={data.logement.guideTexte}></textarea>
      </label>

      <fieldset class="space-y-3 rounded-xl border border-bordure p-4">
        <legend class="px-1 text-sm font-semibold">
          {t.lgGuidePartenaire}
        </legend>
        <p class="text-xs text-encre-faine">
          {t.lgGuideLienAide}
        </p>
        <label class="ui-champ-groupe">
          <span class="ui-label">{t.lgGuideNom}</span>
          <input
            class="ui-champ"
            name="guidePartenaireNom"
            maxlength="80"
            defaultValue={data.logement.guidePartenaireNom}
            placeholder="Guide Touch Stay"
          />
        </label>
        <label class="ui-champ-groupe">
          <span class="ui-label">{t.lgGuideUrl}</span>
          <input
            class="ui-champ"
            name="guidePartenaireUrl"
            type="url"
            maxlength="500"
            defaultValue={data.logement.guidePartenaireUrl}
            placeholder="https://guide.example.fr/…"
          />
        </label>
      </fieldset>

      {#if form?.message && form.action === "guide"}
        <p
          class={form.ok ? "ui-alerte ui-alerte--ok" : "ui-alerte ui-alerte--danger"}
          role={form.ok ? "status" : "alert"}
        >
          {form.message}
        </p>
      {/if}

      <button class="ui-bouton ui-bouton--primaire" type="submit">
        {t.gEnregistrer}
      </button>
    </form>
  </section>

  <section class="ui-carte space-y-4">
    <div>
      <h2 class="text-lg font-semibold">{t.enrTitre}</h2>
      <p class="mt-1 text-sm text-encre-douce">{t.enrAide}</p>
    </div>
    <form method="POST" action="?/enregistrement" class="space-y-4">
      <input type="hidden" name="logementId" value={data.logement.id} />
      <label class="ui-label block space-y-1">
        <span>{t.enrNumero}</span>
        <input
          class="ui-champ"
          name="numeroEnregistrement"
          defaultValue={saisieEnregistrement.numero}
          maxlength="64"
          placeholder="ex. 06088202600012"
        />
      </label>
      <label class="flex min-h-11 items-start gap-3 text-sm">
        <input
          class="mt-1"
          type="checkbox"
          name="enregistrementObligatoire"
          defaultChecked={saisieEnregistrement.obligatoire}
        />
        <span class="font-medium">{t.enrObligatoire}</span>
      </label>
      {#if form?.message && form.action === "enregistrement"}
        <p
          class={form.ok ? "ui-alerte ui-alerte--ok" : "ui-alerte ui-alerte--danger"}
          role={form.ok ? "status" : "alert"}
        >
          {form.message}
        </p>
      {/if}
      <button class="ui-bouton ui-bouton--primaire" type="submit">
        {t.enrEnregistrer}
      </button>
    </form>
  </section>

  <section class="ui-carte space-y-4">
    <div>
      <h2 class="text-lg font-semibold">{t.gWifiRotationTitre}</h2>
      <p class="mt-1 text-sm text-encre-douce">{t.gWifiRotationAide}</p>
    </div>
    <div class="rounded-controle border border-bordure bg-surface-2 p-3 text-sm">
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <p class="font-semibold">{t.gAgentTitre}</p>
        <p class="font-medium" class:text-ok={data.agentLocal.actif}>
          {data.agentLocal.actif ? t.gAgentActif : t.gAgentInactif}
        </p>
      </div>
      <p class="mt-1 text-encre-douce">{t.gAgentAide}</p>
      <form method="POST" action="?/site" class="mt-3 flex flex-wrap items-end gap-2">
        <input type="hidden" name="logementId" value={data.logement.id} />
        <label class="ui-champ-groupe">
          <span class="ui-label">{t.gSiteTitre}</span>
          <select class="ui-champ" name="siteId">
            <option value="">{t.gSiteAucun}</option>
            {#each data.sites as site (site.id)}
              <option value={site.id} selected={data.agentLocal.siteId === site.id}>
                {site.nom} ({site.code})
              </option>
            {/each}
          </select>
        </label>
        <button class="ui-bouton ui-bouton--secondaire" type="submit">
          {t.gSiteEnregistrer}
        </button>
      </form>
      <p class="mt-1 text-xs text-encre-douce">{t.gSiteAide}</p>
      {#if form?.message && form.action === "site"}
        <p
          class={form.ok ? "ui-alerte ui-alerte--ok" : "ui-alerte ui-alerte--danger"}
          role={form.ok ? "status" : "alert"}
        >
          {form.message}
        </p>
      {/if}
      {#if data.agentLocal.actif}
        <p class="mt-1">
          {data.agentLocal.siteNom ?? ""} ·
          {data.agentLocal.dernierContactLe
            ? tf(t.gAgentDernierContact, { date: formaterDateHeure(data.agentLocal.dernierContactLe, data.langue) }, data.langue)
            : t.gAgentJamaisContacte}
        </p>
        {#if data.agentLocal.commandes.length > 0}
          <div class="mt-3">
            <p class="font-medium">{t.gCommandesTitre}</p>
            <ul class="mt-1 space-y-1">
              {#each data.agentLocal.commandes as commande (commande.id)}
                <li class="flex flex-wrap justify-between gap-2 text-xs">
                  <span>
                    {commande.type === "wifi_invite_creer"
                      ? t.gWifiRotationTitre
                      : commande.type === "wifi_principal_changer"
                        ? t.gWifiPrincipalTitre
                        : t.gCommandeTypeHa}
                  </span>
                  <span>
                    {t.gCommandeStatut[
                      commande.statut as keyof typeof t.gCommandeStatut
                    ]}
                  </span>
                  <span class="text-encre-faine">
                    {formaterDateHeure(commande.creeLe, data.langue)}
                  </span>
                </li>
              {/each}
            </ul>
          </div>
        {/if}
      {/if}
    </div>
    <form method="POST" action="?/rotationWifi" class="flex flex-wrap items-end gap-3">
      <input type="hidden" name="logementId" value={data.logement.id} />
      <label class="ui-champ-groupe">
        <span class="ui-label">{t.gWifiRotationDepart}</span>
        <input
          class="ui-champ"
          type="date"
          name="depart"
          value={data.departDefaut}
        />
      </label>
      <button class="ui-bouton ui-bouton--secondaire" type="submit">
        {t.gWifiRotationBouton}
      </button>
    </form>
    {#if form?.message && form.action === "wifi"}
      <p
        class={form.ok ? "ui-alerte ui-alerte--ok" : "ui-alerte ui-alerte--danger"}
        role={form.ok ? "status" : "alert"}
      >
        {form.message}
      </p>
    {/if}
  </section>

  <section class="ui-carte space-y-4">
    <div>
      <h2 class="text-lg font-semibold">{t.gWifiPrincipalTitre}</h2>
      <p class="mt-1 text-sm text-encre-douce">{t.gWifiPrincipalAide}</p>
    </div>
    <form method="POST" action="?/wifiPrincipal" class="space-y-3">
      <input type="hidden" name="logementId" value={data.logement.id} />
      <div class="grid gap-4 sm:grid-cols-2">
        <label class="ui-champ-groupe">
          <span class="ui-label">{t.gWifiReseau}</span>
          <input
            class="ui-champ"
            name="wifiPrincipalSsid"
            maxlength="32"
            value={data.logement.wifiPrincipalSsid}
          />
        </label>
        <label class="ui-champ-groupe">
          <span class="ui-label">{t.gWifiMdp}</span>
          <input
            class="ui-champ"
            name="wifiPrincipalPassword"
            minlength="8"
            maxlength="63"
            value={data.logement.wifiPrincipalPassword}
          />
        </label>
      </div>
      <p class="text-xs text-encre-faine">{t.gWifiPrincipalAvertissement}</p>
      <div class="flex flex-wrap gap-3">
        <button
          class="ui-bouton ui-bouton--secondaire"
          type="submit"
          name="cible"
          value="lcd"
        >
          {t.gWifiPrincipalEnregistrer}
        </button>
        <button
          class="ui-bouton ui-bouton--primaire"
          type="submit"
          name="cible"
          value="box"
        >
          {t.gWifiPrincipalChanger}
        </button>
      </div>
    </form>
    {#if form?.message && form.action === "wifiPrincipal"}
      <p
        class={form.ok ? "ui-alerte ui-alerte--ok" : "ui-alerte ui-alerte--danger"}
        role={form.ok ? "status" : "alert"}
      >
        {form.message}
      </p>
    {/if}
  </section>

  <section class="ui-carte">
    <a
      class="ui-bouton ui-bouton--secondaire"
      href="/hote/logements/{data.logement.id}/guide"
    >
      {t.lgGuideStructure}
    </a>
    <p class="mt-2 text-xs text-encre-faine">
      {t.lgGuideStructureAide}
    </p>
  </section>

  <section class="ui-carte space-y-2">
    <a
      class="ui-bouton ui-bouton--secondaire"
      href="/hote/logements/{data.logement.id}/serrure"
    >
      {t.lgSerrureLien}
    </a>
    <p class="text-xs text-encre-faine">
      {t.lgSerrureAide}
    </p>
  </section>

  <section class="ui-carte space-y-4" id="calendrier">
    <div>
      <h2 class="text-lg font-semibold">{t.gCalTitre}</h2>
      <p class="mt-1 text-sm text-encre-douce">{t.gCalDescription}</p>
    </div>
    <input class="ui-champ font-mono text-xs" readonly value={data.urlCalendrier} />
    <div class="flex flex-wrap items-center gap-3">
      <a class="ui-bouton ui-bouton--secondaire" href={data.urlCalendrier}>
        {t.gTelecharger}
      </a>
      <a class="ui-lien-action text-sm" href="/hote/planning">{t.gVoirPlanning}</a>
    </div>
    <p class="text-xs text-encre-faine">{t.gCalAide}</p>
  </section>

  <a class="ui-lien-action text-sm" href="/hote">{t.gDash}</a>
</main>
