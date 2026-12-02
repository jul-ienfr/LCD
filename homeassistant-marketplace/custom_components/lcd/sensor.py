"""Plateforme `sensor` de l'intégration LCD."""

from __future__ import annotations

from datetime import date
from typing import Any

from homeassistant.components.sensor import (
    SensorDeviceClass,
    SensorEntity,
    SensorStateClass,
)
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .const import DOMAIN
from .entity import EntiteLogement, logements_du_parc


class AlertesSensor(EntiteLogement, SensorEntity):
    """Nombre d'alertes actives sur un logement."""

    suffixe = "alertes"
    libelle = "Alertes"

    _attr_translation_key = "alertes"
    _attr_icon = "mdi:alert-circle-outline"
    _attr_state_class = SensorStateClass.MEASUREMENT

    @property
    def native_value(self) -> int | None:
        alertes = self.fiche.get("alertes")
        return len(alertes) if isinstance(alertes, list) else None

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        attributs = super().extra_state_attributes
        alertes = self.fiche.get("alertes")
        if isinstance(alertes, list):
            # Texte libre côté moteur : borné pour rester sous la limite d'état.
            attributs["alertes_detail"] = [str(a)[:200] for a in alertes[:10]]
        return attributs


class OccupationSensor(EntiteLogement, SensorEntity):
    """Occupation rapportée par le moteur decision."""

    suffixe = "occupation"
    libelle = "Occupation"

    _attr_translation_key = "occupation"
    _attr_icon = "mdi:home-account"

    @property
    def native_value(self) -> str | None:
        valeur = self.fiche.get("occupation")
        if valeur is None:
            return None
        if isinstance(valeur, bool):
            return "occupe" if valeur else "libre"
        if isinstance(valeur, str):
            return valeur[:255]
        return None


class AgeDonneesSensor(EntiteLogement, SensorEntity):
    """Âge de la donnée en secondes : l'indicateur honnête de fraîcheur."""

    suffixe = "age_donnees"
    libelle = "Âge des données"

    _attr_translation_key = "age_donnees"
    _attr_icon = "mdi:timer-outline"
    _attr_device_class = SensorDeviceClass.DURATION
    _attr_native_unit_of_measurement = "s"
    _attr_state_class = SensorStateClass.MEASUREMENT

    @property
    def native_value(self) -> float | None:
        valeur = self.fiche.get("age_s")
        try:
            return float(valeur) if valeur is not None else None
        except (TypeError, ValueError):
            return None


class PrixDirectSensor(EntiteLogement, SensorEntity):
    """Prix direct du jour, si la grille 7 jours le contient.

    `prix_7j` est une liste de paires `[jour, prix]`. On expose le prix du
    jour courant ; sinon l'état reste inconnu plutôt que de prendre le
    premier élément, qui peut être demain.
    """

    suffixe = "prix_direct"
    libelle = "Prix direct"

    _attr_translation_key = "prix_direct"
    _attr_icon = "mdi:currency-eur"
    _attr_native_unit_of_measurement = "EUR"
    _attr_device_class = SensorDeviceClass.MONETARY

    @property
    def native_value(self) -> float | None:
        grille = self.fiche.get("prix_7j")
        if not isinstance(grille, list):
            return None
        aujourdhui = date.today().isoformat()
        for entree in grille:
            if not isinstance(entree, (list, tuple)) or len(entree) != 2:
                continue
            jour, prix = entree
            if str(jour) != aujourdhui:
                continue
            try:
                return float(prix)
            except (TypeError, ValueError):
                return None
        return None

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        attributs = super().extra_state_attributes
        grille = self.fiche.get("prix_7j")
        if isinstance(grille, list):
            propres = [
                [str(j), p]
                for e in grille
                if isinstance(e, (list, tuple)) and len(e) == 2
                for j, p in (e,)
            ]
            attributs["grille_7j"] = propres[:7]
        return attributs


SENSORS: tuple[type[EntiteLogement], ...] = (
    AlertesSensor,
    OccupationSensor,
    AgeDonneesSensor,
    PrixDirectSensor,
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
        for classe in SENSORS
    )


__all__ = [
    "async_setup_entry",
    "SENSORS",
    "AlertesSensor",
    "OccupationSensor",
    "AgeDonneesSensor",
    "PrixDirectSensor",
]
