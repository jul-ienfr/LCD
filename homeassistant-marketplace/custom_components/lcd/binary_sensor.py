"""Plateforme `binary_sensor` de l'intégration LCD."""

from __future__ import annotations

from homeassistant.components.binary_sensor import (
    BinarySensorDeviceClass,
    BinarySensorEntity,
)
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .const import DOMAIN
from .entity import EntiteLogement, logements_du_parc


class BoxInjoignableSensor(EntiteLogement, BinarySensorEntity):
    """`on` quand la fiche est `stale` ou porte des erreurs de fan-out.

    C'est l'entité qui distingue « aucune alerte » de « box muette ». Sans
    elle, un parc éteint ressemblerait à un parc calme.
    """

    suffixe = "box_injoignable"
    libelle = "Box injoignable"

    _attr_translation_key = "box_injoignable"
    _attr_device_class = BinarySensorDeviceClass.PROBLEM

    @property
    def is_on(self) -> bool | None:
        fiche = self.fiche
        if not fiche:
            return None
        return bool(fiche.get("stale")) or bool(fiche.get("erreurs"))


class CoproVerifieeSensor(EntiteLogement, BinarySensorEntity):
    """Copro vérifiée (REQ-L-001). `off` = mise en ligne bloquée côté LCD."""

    suffixe = "copro_verifiee"
    libelle = "Copro vérifiée"

    _attr_translation_key = "copro_verifiee"
    _attr_icon = "mdi:home-city-outline"

    @property
    def is_on(self) -> bool | None:
        valeur = self.fiche.get("copro_verifiee")
        return None if valeur is None else bool(valeur)


BINARY_SENSORS: tuple[type[EntiteLogement], ...] = (
    BoxInjoignableSensor,
    CoproVerifieeSensor,
)


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    coordinator = hass.data[DOMAIN][entry.entry_id]
    async_add_entities(
        classe(coordinator, box_id, logement_id, nom)
        for box_id, logement_id, nom in logements_du_parc(coordinator)
        for classe in BINARY_SENSORS
    )


__all__ = [
    "async_setup_entry",
    "BINARY_SENSORS",
    "BoxInjoignableSensor",
    "CoproVerifieeSensor",
]
