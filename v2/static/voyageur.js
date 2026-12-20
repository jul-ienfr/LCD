/*
 * Guide voyageur — comportements HTML-first (T053/T054).
 *
 * Ce fichier est chargé par la page `/voyageur` même quand Svelte n'hydrate
 * pas (`csr = false`) : un script externe s'exécute, contrairement au script
 * rendu par un composant Svelte 5 dans un `<template>`.
 *
 * - impression : un `<details>` replié ne s'imprime pas, on déplie tout avant ;
 * - hors ligne : le bandeau `[data-hors-ligne]` suit l'état réel du navigateur.
 */
(function () {
  function deplierPourImpression() {
    var sections = document.querySelectorAll("details[data-section-repliable]");
    for (var i = 0; i < sections.length; i += 1) {
      sections[i].setAttribute("open", "");
    }
  }

  window.addEventListener("beforeprint", deplierPourImpression);

  // `emulateMedia()` et certains navigateurs changent la media query sans
  // déclencher `beforeprint`.
  var mediaPrint = window.matchMedia && window.matchMedia("print");
  if (mediaPrint && mediaPrint.addEventListener) {
    mediaPrint.addEventListener("change", function (evenement) {
      if (evenement.matches) deplierPourImpression();
    });
  }

  function appliquerHorsLigne() {
    var bloc = document.querySelector("[data-hors-ligne]");
    if (bloc) bloc.hidden = navigator.onLine !== false;
  }

  window.addEventListener("online", appliquerHorsLigne);
  window.addEventListener("offline", appliquerHorsLigne);
  appliquerHorsLigne();
})();
