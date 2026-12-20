<script lang="ts">
  /**
   * Partage Wi-Fi : QR universel + profil iPhone.
   *
   * Le QR est le seul geste qui fonctionne sur Android ET iPhone sans
   * application : l'appareil photo propose de rejoindre le réseau. Le profil
   * `.mobileconfig` est le chemin natif d'iOS ; Android n'a pas d'équivalent
   * ouvert, d'où la mention explicite.
   */
  let {
    ssid,
    qrUrl,
    profilUrl,
    titre,
    conseil,
    iphone,
    android,
  }: {
    ssid: string;
    qrUrl: string;
    profilUrl: string;
    titre: string;
    conseil: string;
    iphone: string;
    android: string;
  } = $props();
</script>

<div class="mt-4 rounded-controle border border-bordure bg-surface-2 p-3">
  <p class="text-sm font-semibold">{titre}</p>
  <div class="mt-3 flex flex-col items-start gap-4 sm:flex-row sm:flex-wrap">
    <img
      src={qrUrl}
      alt={`QR code Wi-Fi ${ssid}`}
      width="180"
      height="180"
      loading="lazy"
      class="h-44 w-44 max-w-full rounded bg-white p-1"
    />
    <div class="min-w-0 flex-1 space-y-2 text-sm">
      <p class="text-encre-douce">{conseil}</p>
      <a
        class="ui-bouton ui-bouton--secondaire ui-bouton--petit inline-flex max-w-full whitespace-normal text-center"
        href={profilUrl}
        download
      >
        {iphone}
      </a>
      <p class="text-xs text-encre-faine">{android}</p>
    </div>
  </div>
</div>
