// Îlot PWA optionnel (T610) : installation et notifications.
// Chargé uniquement sur /hote/installation, jamais sur les routes voyageur.
(() => {
  const installer = document.querySelector("[data-pwa-installer]");
  const notifications = document.querySelector("[data-pwa-notifications]");
  const statut = document.querySelector("[data-pwa-statut]");
  const source = document.querySelector("[data-pwa-textes]");
  let textes = {};
  try {
    textes = JSON.parse(source?.getAttribute("data-pwa-textes") ?? "{}") ?? {};
  } catch {
    textes = {};
  }
  const dire = (texte) => {
    if (statut && typeof texte === "string") statut.textContent = texte;
  };

  const cleDepuisBase64 = (base64) => {
    const padding = "=".repeat((4 - (base64.length % 4)) % 4);
    const brut = atob(
      (base64 + padding).replace(/-/g, "+").replace(/_/g, "/"),
    );
    return Uint8Array.from([...brut].map((c) => c.charCodeAt(0)));
  };

  /**
   * Abonne l'appareil au push serveur. Retourne false si les clés VAPID ne
   * sont pas configurées ou si le navigateur refuse : on retombe alors sur
   * une notification locale de confirmation.
   */
  const abonnerPush = async () => {
    const registration = await navigator.serviceWorker?.ready;
    if (!registration?.pushManager) return false;
    const info = await fetch("/api/push/abonnement", {
      headers: { accept: "application/json" },
    })
      .then((reponse) => reponse.json())
      .catch(() => null);
    if (!info?.disponible || !info.publicKey) return false;
    const existant = await registration.pushManager.getSubscription();
    const abonnement =
      existant ??
      (await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: cleDepuisBase64(info.publicKey),
      }));
    const reponse = await fetch("/api/push/abonnement", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(abonnement),
    });
    return reponse.ok;
  };

  const autonome =
    window.matchMedia?.("(display-mode: standalone)").matches === true ||
    window.navigator.standalone === true;
  if (autonome) dire(textes.installee);

  let invite = null;
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    invite = event;
    if (installer) installer.hidden = false;
  });

  installer?.addEventListener("click", async () => {
    if (!invite) return;
    invite.prompt();
    await invite.userChoice;
    invite = null;
    installer.hidden = true;
  });

  window.addEventListener("appinstalled", () => {
    dire(textes.installee);
    if (installer) installer.hidden = true;
  });

  if (!("Notification" in window)) {
    if (notifications) notifications.disabled = true;
    dire(textes.nonSupportees);
    return;
  }
  if (Notification.permission === "granted") dire(textes.activees);

  notifications?.addEventListener("click", async () => {
    const permission = await Notification.requestPermission();
    if (permission === "granted") {
      const abonne = await abonnerPush().catch(() => false);
      if (abonne) {
        dire(textes.activeesAppareil);
        return;
      }
      dire(textes.activees);
      const registration = await navigator.serviceWorker?.ready;
      await registration?.showNotification("LCD Parc", {
        body: textes.notifCorps ?? "",
        icon: "/icons/icon-192.png",
      });
      return;
    }
    dire(
      permission === "denied" ? textes.refusees : textes.nonActivees,
    );
  });
})();
