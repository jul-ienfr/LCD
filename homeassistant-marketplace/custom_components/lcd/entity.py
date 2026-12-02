"""Base commune des entités LCD.

« Dégradé dit, jamais inventé » : une fiche `stale` reste disponible mais
marquée. Toute dérivée hérite de `EntiteLogement`, qui expose `stale`,
`age_s`, `fetched_at` et `erreurs` une seule fois, au même endroit.
"""

from __future__ import annotations

from typing import Any

from homeassistant.helpers.entity import DeviceInfo
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .const import DOMAIN, NAME
from .coordinator import LcdCoordinator

# Clés d'aperçu délibérément exposées en attributs. Le reste de l'aperçu
# (journal, todos, routage, bornes) vit dans l'UI LCD : un attribut d'entité
# finit dans la base du recorder et dans les exports.
ATTRIBUTS_PERES: tuple[str, ...] = (
    "stale",
    "erreurs",
    "age_s",
    "fetched_at",
    "copro_verifiee",
    "config_ok",
    "ha_vivante",
)


def device_info_pour(box_id: str) -> DeviceInfo:
    """Une box = un appareil HA ; ses logements sont des entités de cet appareil."""
    identifiant = box_id or "passerelle"
    return DeviceInfo(
        identifiers={(DOMAIN, identifiant)},
        name=f"{NAME} · {identifiant}" if box_id else NAME,
        manufacturer="LCD",
        model="Box logement",
    )


class EntiteLogement(CoordinatorEntity[LcdCoordinator]):
    """Entité attachée à un logement d'une box."""

    _attr_has_entity_name = True

    #: Suffixe d'unicité, redéfini par chaque sous-classe (ex. "alertes").
    suffixe = "entite"

    def __init__(
        self,
        coordinator: LcdCoordinator,
        box_id: str,
        logement_id: str,
        nom: str,
    ) -> None:
        super().__init__(coordinator)
        self.box_id = box_id
        self.logement_id = logement_id
        self.nom_logement = nom
        # Noms lisibles : l'`entity_id` reste dérivé du nom de l'entité, mais
        # l'identité stable est `unique_id` — renommer ne casse rien.
        self._attr_name = f"{self.libelle} {nom}"
        self._attr_unique_id = f"{box_id}_{logement_id}_{self.suffixe}"
        self._attr_device_info = device_info_pour(box_id)

    #: Libellé lisible, redéfini par chaque sous-classe.
    libelle = "LCD"

    @property
    def fiche(self) -> dict[str, Any]:
        """Fiche de ce logement dans le dernier aperçu, ou {} si absente."""
        donnees = self.coordinator.data
        if donnees is None:
            return {}
        return donnees.by_logement(self.logement_id) or {}

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        fiche = self.fiche
        attributs: dict[str, Any] = {
            "logement_id": self.logement_id,
            "box_id": self.box_id,
            "stale": bool(fiche.get("stale")),
        }
        for cle in ATTRIBUTS_PERES:
            if cle in fiche and cle not in attributs:
                valeur = fiche[cle]
                if cle == "erreurs" and isinstance(valeur, list):
                    valeur = [str(e)[:200] for e in valeur[:5]]
                attributs[cle] = valeur
        return attributs

    @property
    def available(self) -> bool:
        """Disponible si le cycle a réussi ET si le logement existe encore.

        Une fiche `stale` reste disponible : donnée réelle mais ancienne,
        affichée marquée, jamais remplacée par un « indisponible » qui
        effacerait l'information.
        """
        return super().available and bool(self.fiche)


def logements_du_parc(coordinator: LcdCoordinator) -> list[tuple[str, str, str]]:
    """Triplets (box_id, logement_id, nom) du dernier aperçu."""
    donnees = coordinator.data
    return [] if donnees is None else donnees.all_logements


__all__ = [
    "ATTRIBUTS_PERES",
    "EntiteLogement",
    "device_info_pour",
    "logements_du_parc",
]
