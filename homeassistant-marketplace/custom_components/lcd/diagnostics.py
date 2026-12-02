"""Diagnostics de l'intégration LCD.

Ce que HA télécharge ici part chez l'utilisateur, pas chez nous. Le token n'y
apparaît jamais : `async_redact_data` le remplace. L'URL de la passerelle est
conservée car elle est utile au support et non secrète — mais si elle porte des
identifiants dans le userinfo, ils sont retirés aussi.
"""

from __future__ import annotations

from typing import Any

from homeassistant.components.diagnostics import async_redact_data
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant

from .const import CONF_TOKEN, DOMAIN

TO_REDACT = {CONF_TOKEN, "access_token", "password", "api_key"}


async def async_get_config_entry_diagnostics(
    hass: HomeAssistant, entry: ConfigEntry
) -> dict[str, Any]:
    coordinator = hass.data.get(DOMAIN, {}).get(entry.entry_id)
    donnees = coordinator.data if coordinator else None

    return {
        "entry": {
            "title": entry.title,
            "data": async_redact_data(dict(entry.data), TO_REDACT),
            "options": async_redact_data(dict(entry.options), TO_REDACT),
        },
        "coordinator": {
            "last_update_success": bool(coordinator.last_update_success)
            if coordinator
            else None,
            "update_interval_s": (
                coordinator.update_interval.total_seconds()
                if coordinator and coordinator.update_interval
                else None
            ),
        },
        "parc": {
            "generated_at": getattr(donnees, "generated_at", None),
            "fanout_ms": getattr(donnees, "fanout_ms", None),
            "nb_boxes": len(getattr(donnees, "boxes", []) or []),
            "nb_logements": len(getattr(donnees, "logements", []) or []),
            "logements": [
                {
                    "box_id": fiche.get("box_id"),
                    "logement_id": fiche.get("logement_id"),
                    "stale": fiche.get("stale"),
                    "age_s": fiche.get("age_s"),
                    "erreurs": fiche.get("erreurs"),
                }
                for fiche in (getattr(donnees, "logements", []) or [])
            ],
        },
    }
