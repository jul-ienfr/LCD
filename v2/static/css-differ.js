// Bascule les feuilles de style differees (rel=preload) en feuilles actives
// des que le navigateur les a telechargees. Externe : aucun handler inline,
// donc la politique CSP 'script-src self' reste respectee (spec 011, T050).
//
// Trois pieges mesures le 2026-12-15 sur /reserver :
// 1. `link.sheet` reste null pour un lien en rel=preload meme apres son
//    chargement : tester `sheet` ne suffit jamais a basculer.
// 2. L'evenement `load` peut etre perdu si la ressource est deja en cache
//    (service worker) avant l'ajout de l'ecouteur : la bascule ne vient
//    alors jamais et les utilitaires Tailwind de la vue logement
//    (`max-md:hidden`...) manquent, les deux boutons d'envoi s'affichent.
// 3. SvelteKit remplace tout le <head> a chaque navigation cliente, ce qui
//    tue un MutationObserver branche sur l'ancien head.
// Parade : un sondage periodique au niveau fenetre (il survit au
// remplacement du head) qui bascule des que le Resource Timing confirme la
// fin du telechargement, plus l'ecouteur `load` en reactif.
function estChargee(lien) {
  if (lien.sheet) return true;
  const entrees = performance.getEntriesByType("resource");
  return entrees.some(
    (entree) => entree.name === lien.href && entree.responseEnd > 0,
  );
}

function basculer(lien) {
  if (lien.rel === "preload" && estChargee(lien)) {
    lien.rel = "stylesheet";
    return true;
  }
  return lien.rel !== "preload";
}

function scanner() {
  const liens = document.querySelectorAll("link[data-css-differ]");
  for (const lien of liens) {
    if (lien.rel !== "preload") continue;
    if (!lien.dataset.cssDifferArme) {
      lien.dataset.cssDifferArme = "1";
      lien.addEventListener(
        "load",
        () => {
          lien.rel = "stylesheet";
        },
        { once: true },
      );
    }
    basculer(lien);
  }
}

scanner();
setInterval(scanner, 100);
